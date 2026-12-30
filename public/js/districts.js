// ═══════════════════════════════════════════════════════════════════════════
// v2.2：全城搬上小岛（海岸线/沙滩在 map.js）；外城全部建筑可进入 + 粗粝风化风格 + 多块空地 + 外城行人路线 + 直升机
// v2.1 外城：720m × 720m 大地图生成器
//   · 地形 / 环路(±104) / 十字高速(x=0,z=0) / 外环高速(±300) / 放射连接路
//   · 北：航天基地（总装测试厂房 / 发射台+火箭+发射塔 / 指挥控制中心 / 科普馆 / 雷达阵 / 燃料罐 / 机库 / 停车场）
//   · 东：联合军事基地（联合指挥大楼 / 兵营A,B / 军械库 / 野战医院 / 停机坪+直升机 / 靶场 / 哨塔+岗哨）
//   · 南：港务工业区（物流仓库A,B / 港务调度中心 / 集装箱堆场 / 塔吊 / 加油站）
//   · 西：山脊新城（市立医院 / 警察局 / 购物中心 / 中央公园 / 消防局+消防车 / 公寓）
//   · 四角：边防哨所(NE) / 西郊农场(SW) / 荒原遗迹(NW) / 220kV 变电站(SE)
//   · 输出 m.roadNet = { nodes:[{x,z}], adj }（前 25 个节点与 police.js 原 5×5 内城网格完全一致）
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { buildExpansion } from './expansion.js';
import { buildElevated } from './elevated.js';   // v2.8：十字高架快速路
import { buildServices } from './services.js';   // v2.8：功能性建筑群（32 栋）
import { LEGACY_SHOP } from './shop_theme.js';   // v4.1：港区 / 山脊店铺独立招牌主题
import { buildSkyline36 } from './skyline.js';
import { dressBlockRoof } from './roofs.js';   // v4.2：装饰楼/机库屋顶贴图与结构   // v3.6：屋顶精修 + 高楼天桥网络 + 星耀广场购物中心

export const WORLD = 480;   // v2.7：世界半径（960m × 960m 岛屿）
const ROADS = [-60, -30, 0, 30, 60];    // 内城道路中心线（与 map.js 一致）

export function buildOuterWorld(m) {
  const g = m.group, T = m.textures;
  const rnd = () => m.rnd();
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  /* ═════════════ 通用小工具 ═════════════ */
  const matS = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.82, metalness: o.metal ?? 0.06, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 1 });
  const box = (cx, cy, cz, w, h, d, mat, ry = 0) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); q.position.set(cx, cy, cz); q.rotation.y = ry; q.castShadow = true; q.receiveShadow = true; g.add(q); return q; };
  const cyl = (cx, cz, r0, r1, h, y, mat, seg = 18) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat); q.position.set(cx, y, cz); q.castShadow = true; q.receiveShadow = true; g.add(q); return q; };
  const cone = (cx, cz, r, h, y, mat, seg = 16) => { const q = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat); q.position.set(cx, y, cz); q.castShadow = true; g.add(q); return q; };
  const ball = (cx, cy, cz, r, mat) => { const q = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat); q.position.set(cx, cy, cz); q.castShadow = true; q.receiveShadow = true; g.add(q); return q; };

  function plane(x0, z0, x1, z1, y, mat) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
    p.rotation.x = -Math.PI / 2; p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); p.receiveShadow = true; g.add(p); return p;
  }
  function pad(x0, z0, x1, z1, color = 0x8d8980, o = {}) {
    const mat = o.grass
      ? new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 })
      : m._std(T.concrete, Math.max(2, Math.round(Math.max(x1 - x0, z1 - z0) / 9)), { color, roughness: 0.96 });
    return plane(x0, z0, x1, z1, o.y ?? 0.012, mat);
  }

  /* ---- 道路贴图（横向 / 纵向） ---- */
  function makeRoadTex(vertical) {
    const W = vertical ? 128 : 512, H = vertical ? 512 : 128;
    const t = m._canvasTex(W, H, (ctx) => {
      ctx.fillStyle = '#2d3035'; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 420; i++) { const v = 90 + (rnd() * 80 | 0); ctx.fillStyle = `rgba(${v},${v},${v + 6},${0.03 + rnd() * 0.05})`; ctx.fillRect(rnd() * W, rnd() * H, 2, 2); }
      ctx.fillStyle = '#e8c33a';
      if (!vertical) for (let x = 14; x < W; x += 128) ctx.fillRect(x, H / 2 - 4, 66, 8);
      else for (let y = 14; y < H; y += 128) ctx.fillRect(W / 2 - 4, y, 8, 66);
      ctx.fillStyle = 'rgba(235,235,235,0.82)';
      if (!vertical) { ctx.fillRect(0, 5, W, 4); ctx.fillRect(0, H - 9, W, 4); }
      else { ctx.fillRect(5, 0, 4, H); ctx.fillRect(W - 9, 0, 4, H); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const texRoadH = makeRoadTex(false), texRoadV = makeRoadTex(true);
  function road(x0, z0, x1, z1) {
    const horiz = (x1 - x0) >= (z1 - z0);
    const len = horiz ? (x1 - x0) : (z1 - z0), wid = horiz ? (z1 - z0) : (x1 - x0);
    const tx = (horiz ? texRoadH : texRoadV).clone(); tx.needsUpdate = true;
    if (horiz) tx.repeat.set(Math.max(1, len / 16), 1); else tx.repeat.set(1, Math.max(1, len / 16));
    const p = new THREE.Mesh(new THREE.PlaneGeometry(horiz ? len : wid, horiz ? wid : len), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.93, metalness: 0.02 }));
    p.rotation.x = -Math.PI / 2; p.position.set((x0 + x1) / 2, 0.022, (z0 + z1) / 2); p.receiveShadow = true; g.add(p);
    m.radarRects.push({ x0, z0, x1, z1, type: 'road' });
    return p;
  }

  /* ---- 不可进入的装饰楼（体块 + 立面窗格 + 碰撞 + 雷达） ---- */
  function block(x0, z0, x1, z1, h, o = {}) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    const cols = Math.max(3, Math.round(w / 3.4)), rows = Math.max(1, Math.round(h / 3.4));
    const tex = m._facadeTexture(o.color || 0x8b93a0, cols, rows, 0.08, true);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, metalness: 0.04 });
    const mm = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); mm.position.set(cx, h / 2, cz); mm.castShadow = true; mm.receiveShadow = true; g.add(mm);
    m.addBox(x0, 0, z0, x1, h, z1, 'concrete');
    m.radarRects.push({ x0, z0, x1, z1, type: 'bld' });
    dressBlockRoof(m, { x0, z0, x1, z1, h, name: o.name || '机库', accent: o.accent || '#ffd27a' });   // v4.2：机库/装饰楼屋顶改金属屋面 + 立体屋脊/天窗（不再用立面贴图当顶）
    if (o.name) {
      const sg = m._signPlane(o.name, o.accent || '#3ee6ff', Math.min(w * 0.6, 8), 1.15, o.sub || '', true);
      sg.position.set(cx, Math.min(h - 1.2, Math.max(3.4, h * 0.62)), z1 + 0.1); g.add(sg);
      m.radarRects[m.radarRects.length - 1].accent = 'rgba(120,180,230,0.55)';
    }
    return mm;
  }

  const EB = (cfg) => m._enterableBuilding({ light: false, rough: true, ...cfg });   // v2.2：外城建筑统一粗粝风化风格 + 外立面细节
  const L = (id, kind, x, z, yaw = 0, y = 0.15, region) => m.lootSpots.push({ id, kind, x, z, y, yaw, ...(region ? { region } : {}) });
  const N = (x, z, yaw = 0, kind = 'stand', role) => m.npcSpots.push({ x, z, yaw, kind, ...(role ? { role } : {}) });

  /* ═════════════ 地标小模型 ═════════════ */
  function tree(x, z, s = 1, dry = false) {
    const tm = matS(0x5a4230, { rough: 0.95 });
    cyl(x, z, 0.11 * s, 0.17 * s, 2.4 * s, 1.2 * s, tm, 7);
    const lm = matS(dry ? 0x6f7a4a : 0x2f7a46, { rough: 0.88 });
    for (const [ox, oy, oz, r] of [[0, 0.5, 0, 1.25], [0.55, 0.05, 0.3, 0.85], [-0.5, 0.12, -0.35, 0.9]]) {
      const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 1), lm); lf.position.set(x + ox * s, (3.1 + oy) * s, z + oz * s); lf.castShadow = true; g.add(lf);
    }
  }
  function rock(x, z, s = 3) {
    const r = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), matS(0x7a7061, { rough: 1 }));
    r.position.set(x, s * 0.42, z); r.scale.set(1 + rnd() * 0.6, 0.62 + rnd() * 0.35, 1 + rnd() * 0.5); r.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    r.castShadow = true; r.receiveShadow = true; g.add(r);
    if (s >= 4) m.addBox(x - s * 0.7, 0, z - s * 0.7, x + s * 0.7, s * 0.75, z + s * 0.7, 'concrete');
  }
  function bench(x, z, ry = 0) {
    const wm = matS(0x7a5a3a, { rough: 0.85 }), sm = matS(0x2c3036, { metal: 0.6 });
    box(x, 0.48, z, 1.9, 0.08, 0.5, wm, ry); box(x - Math.sin(ry) * -0.24, 0.78, z - Math.cos(ry) * 0.24, 1.9, 0.5, 0.07, wm, ry);
    m.addBox(x - 0.8, 0, z - 0.34, x + 0.8, 0.8, z + 0.34, 'wood');
  }
  function lamp(x, z, ry = 0) {
    const pm = matS(0x3a4048, { metal: 0.7, rough: 0.5 });
    cyl(x, z, 0.09, 0.13, 8.2, 4.1, pm, 8);
    box(x + Math.cos(ry) * 0.7, 8.2, z + Math.sin(ry) * 0.7, ry % Math.PI === 0 ? 1.6 : 0.16, 0.12, ry % Math.PI === 0 ? 0.16 : 1.6, pm);
    box(x + Math.cos(ry) * 1.3, 8.08, z + Math.sin(ry) * 1.3, 0.5, 0.1, 0.5, matS(0xfff2cc, { emissive: 0xffe2a0, ei: 1.6 }));
  }
  function crate(x, z, s = 1, h = 1, color = 0x9a7a4a, collide = true) {
    const mm = box(x, h / 2 + 0.02, z, s, h, s, matS(color, { rough: 0.86 }));
    box(x, h + 0.03, z, s + 0.06, 0.06, s + 0.06, matS(0x6a5236, { rough: 0.8 }));
    if (collide) m.addBox(x - s / 2, 0, z - s / 2, x + s / 2, h, z + s / 2, 'wood');
    return mm;
  }
  function tank(x, z, r = 4.2, h = 10, color = 0xd5d9dd) {
    const mm = matS(color, { metal: 0.35, rough: 0.42 });
    cyl(x, z, r, r, h, h / 2 + 0.4, mm, 22);
    cyl(x, z, r + 0.25, r + 0.25, 0.5, 0.25, matS(0x8d939a, { rough: 0.6 }), 22);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), mm); dome.position.set(x, h + 0.4, z); dome.castShadow = true; g.add(dome);
    for (let i = 0; i < 3; i++) cyl(x, z, r + 0.06, r + 0.06, 0.28, h * (0.3 + i * 0.24), matS(0xc23b2e, { rough: 0.6 }), 22);
    m.addBox(x - r * 0.9, 0, z - r * 0.9, x + r * 0.9, h + r * 0.4, z + r * 0.9, 'metal');
  }
  function radarDish(x, z, ry = 0, s = 1) {
    box(x, 0.5, z, 3.4, 1.0, 3.4, matS(0x8d939a, { rough: 0.85 }));
    cyl(x, z, 0.75 * s, 0.5 * s, 6.5 * s, 1.0 + 3.25 * s, matS(0xb9c0c8, { metal: 0.5, rough: 0.5 }), 12);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(4.6 * s, 26, 16, 0, Math.PI * 2, 0, 0.95), new THREE.MeshStandardMaterial({ color: 0xe4e8ec, roughness: 0.42, metalness: 0.35, side: THREE.DoubleSide }));
    dish.position.set(x, 1.0 + 7.4 * s, z); dish.rotation.set(-Math.PI / 2 + 0.55, 0, 0); dish.rotation.y = ry; dish.castShadow = true; g.add(dish);
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 2.6, 8), matS(0x3a4048, { metal: 0.7 })); horn.position.set(x, 1.0 + 8.6 * s, z); horn.rotation.set(0.55, ry, 0); g.add(horn);
    m.addBox(x - 1.9 * s, 0, z - 1.9 * s, x + 1.9 * s, 8.5 * s, z + 1.9 * s, 'metal');
  }
  function watchtower(x, z) {
    const sm = matS(0x4d544c, { metal: 0.5, rough: 0.6 });
    for (const [ox, oz] of [[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15]]) box(x + ox, 3.2, z + oz, 0.2, 6.4, 0.2, sm);
    box(x, 6.5, z, 3.3, 0.24, 3.3, sm);
    for (const [ox, oz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) box(x + ox, 7.6, z + oz, 0.14, 2.0, 0.14, sm);
    box(x, 7.55, z - 1.5, 3.1, 1.0, 0.1, matS(0x5a6258, { rough: 0.8 })); box(x, 7.55, z + 1.5, 3.1, 1.0, 0.1, matS(0x5a6258, { rough: 0.8 }));
    box(x - 1.5, 7.55, z, 0.1, 1.0, 3.1, matS(0x5a6258, { rough: 0.8 })); box(x + 1.5, 7.55, z, 0.1, 1.0, 3.1, matS(0x5a6258, { rough: 0.8 }));
    cone(x, z, 2.5, 1.2, 9.2, matS(0x3f463f, { rough: 0.7 }), 4);
    cyl(x, z, 0.1, 0.1, 0.9, 10.2, sm, 6);
    ball(x, 10.7, z, 0.16, matS(0xff3d5a, { emissive: 0xff2040, ei: 2.0 }));
    m.addBox(x - 1.4, 0, z - 1.4, x + 1.4, 6.6, z + 1.4, 'metal');
  }
  function rocket(x, z) {
    const wm = matS(0xe8ebee, { rough: 0.35, metal: 0.25 }), rd = matS(0xc23b2e, { rough: 0.5 }), dk = matS(0x2e3338, { rough: 0.55, metal: 0.5 });
    // 发射平台
    const plat = cyl(x, z, 9.5, 10.5, 2.2, 1.1, m._std(T.concrete, 3, { color: 0x9a9fa4, roughness: 0.9 }), 8);
    m.addBox(x - 7.2, 0, z - 7.2, x + 7.2, 2.2, z + 7.2, 'concrete');
    const base = 2.2;
    // 芯级 + 4 助推器
    cyl(x, z, 2.3, 2.3, 34, base + 17, wm, 22);
    cone(x, z, 2.3, 7.5, base + 34 + 3.75, rd, 22);
    cyl(x, z, 2.36, 2.36, 0.7, base + 9.5, rd, 22); cyl(x, z, 2.36, 2.36, 0.5, base + 23.5, rd, 22);
    for (const [ox, oz] of [[2.95, 0], [-2.95, 0], [0, 2.95], [0, -2.95]]) {
      cyl(x + ox, z + oz, 0.95, 0.95, 21, base + 10.5, wm, 14);
      cone(x + ox, z + oz, 0.95, 3.0, base + 21 + 1.5, rd, 14);
      cyl(x + ox, z + oz, 0.98, 0.98, 0.45, base + 6.5, rd, 14);
      box(x + ox, base + 0.4, z + oz, 0.9, 0.8, 0.9, dk);
    }
    // 尾翼
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; box(x + Math.cos(a) * 2.6, base + 2.6, z + Math.sin(a) * 2.6, 1.6, 4.2, 0.25, dk, -a); }
    // 喷口
    for (const [ox, oz, r] of [[0, 0, 1.5], [2.95, 0, 0.8], [-2.95, 0, 0.8], [0, 2.95, 0.8], [0, -2.95, 0.8]]) cyl(x + ox, z + oz, r * 0.7, r, 1.2, base - 0.4, dk, 14);
    m.addBox(x - 3.6, 0, z - 3.6, x + 3.6, base + 40, z + 3.6, 'metal');
  }
  function launchTower(x, z, face = 1) {
    const sm = matS(0xb8452f, { metal: 0.35, rough: 0.55 }), gm = matS(0x40464e, { metal: 0.6, rough: 0.5 });
    box(x, 1.0, z, 5.0, 2.0, 5.0, m._std(T.concrete, 2, { color: 0x9aa0a6, roughness: 0.9 }));
    for (const [ox, oz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) box(x + ox, 21, z + oz, 0.4, 40, 0.4, sm);
    for (let y = 4; y <= 40; y += 4.0) { box(x, y, z - 1.6, 3.6, 0.22, 0.22, sm); box(x, y, z + 1.6, 3.6, 0.22, 0.22, sm); box(x - 1.6, y, z, 0.22, 0.22, 3.6, sm); box(x + 1.6, y, z, 0.22, 0.22, 3.6, sm); }
    for (const ay of [12, 21, 31]) { const ax = x + face * 4.6; box(ax, ay, z, 6.2, 0.35, 1.0, gm); box(ax + face * 3.0, ay - 0.5, z, 0.4, 1.0, 1.4, gm); }
    box(x, 41.6, z, 4.4, 0.4, 4.4, gm);
    box(x, 42.8, z + face * 1.0, 0.5, 1.8, 0.5, gm);
    cone(x - face * 1.6, z, 1.6, 1.6, 43.0, sm, 4); cone(x + face * 1.6, z, 1.6, 1.6, 43.0, sm, 4);
    cyl(x, z, 0.09, 0.09, 2.4, 45.4, gm, 6); ball(x, 46.8, z, 0.22, matS(0xff3d5a, { emissive: 0xff2040, ei: 2.2 }));
    m.addBox(x - 2.0, 0, z - 2.0, x + 2.0, 42, z + 2.0, 'metal');
  }
  function hangar(x0, z0, x1, z1, h, o = {}) {
    block(x0, z0, x1, z1, h, { color: o.color || 0x74808c, name: o.name || '机库', accent: o.accent || '#ffd27a' });
    // 正面大门（深色卷帘门）
    const cx = (x0 + x1) / 2, d = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * 0.62, h * 0.72), matS(0x20262e, { rough: 0.6, metal: 0.3 }));
    d.position.set(cx, h * 0.36, z1 + 0.08); g.add(d);
    for (let i = -2; i <= 2; i++) box(cx + i * (x1 - x0) * 0.13, h * 0.36, z1 + 0.1, 0.12, h * 0.72, 0.06, matS(0x6a7480, { metal: 0.5 }));
    box(cx, h * 0.74, z1 + 0.09, (x1 - x0) * 0.66, 0.3, 0.3, matS(0xe8c33a, { rough: 0.6 }));
  }
  function heli(x, z, ry = 0) {
    const grp = new THREE.Group(); grp.position.set(x, 1.9, z); grp.rotation.y = ry; g.add(grp);
    const add = (mesh) => { mesh.castShadow = true; grp.add(mesh); return mesh; };
    const body = matS(0x44563f, { rough: 0.5, metal: 0.35 }), dark = matS(0x22262a, { rough: 0.5, metal: 0.5 }), glass = matS(0x10202c, { rough: 0.15, metal: 0.5, emissive: 0x1d4a6a, ei: 0.5 });
    const b1 = add(new THREE.Mesh(new THREE.SphereGeometry(1.65, 16, 12), body)); b1.scale.set(1.0, 0.95, 1.95);
    const ck = add(new THREE.Mesh(new THREE.SphereGeometry(1.28, 14, 10), glass)); ck.position.set(0, 0.18, 1.15); ck.scale.set(0.95, 0.82, 0.95);
    const tb = add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.14, 4.6, 10), body)); tb.rotation.x = Math.PI / 2; tb.position.set(0, 0.35, -3.9);
    const fin = add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 0.9), body)); fin.position.set(0, 1.0, -6.1);
    const mast = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.55, 8), dark)); mast.position.set(0, 1.85, 0);
    for (let i = 0; i < 4; i++) { const bl = add(new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.07, 0.42), dark)); bl.position.set(0, 2.16, 0); bl.rotation.y = i * Math.PI / 2 + 0.35; }
    const tr = add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.6), dark)); tr.position.set(0, 2.2, -6.0); for (let i = 0; i < 2; i++) { const t = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.1, 0.22), dark)); t.position.set(0, 2.2, -6.0); t.rotation.z = i ? 0.6 : -0.6; }
    for (const sx of [-1.1, 1.1]) { const sk = add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 4.0), dark)); sk.position.set(sx, -1.6, 0.2); for (const sz of [-1.0, 1.2]) { const st = add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), dark)); st.position.set(sx, -1.15, sz); } }
    m.addBox(x - 1.7, 0, z - 6.6, x + 1.7, 3.2, z + 2.6, 'metal');
  }
  function fireTruck(x, z, ry = 0) {
    const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry; g.add(grp);
    const add = (w, h, d, m2, px, py, pz) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m2); q.position.set(px, py, pz); q.castShadow = true; q.receiveShadow = true; grp.add(q); return q; };
    const red = matS(0xc42a22, { rough: 0.45, metal: 0.25 }), dk = matS(0x1d2024, { rough: 0.6, metal: 0.4 }), sil = matS(0xc8ccd0, { metal: 0.7, rough: 0.3 }), glass = matS(0x0f1c26, { rough: 0.15, metal: 0.5 });
    add(2.35, 1.5, 4.2, red, 0, 1.65, -0.9); add(2.3, 1.25, 1.9, red, 0, 1.45, 2.25); add(2.1, 0.55, 0.12, glass, 0, 2.0, 3.2);
    add(1.9, 0.22, 5.6, sil, 0, 2.62, -0.6);
    for (let i = 0; i < 7; i++) add(1.7, 0.07, 0.12, sil, 0, 2.5 + 0.05, -3.2 + i * 0.55), add(0.12, 0.14, 5.2, sil, i % 2 ? 0.85 : -0.85, 2.78, -0.6);
    for (const [wx, wz] of [[-1.15, 2.1], [1.15, 2.1], [-1.15, -0.6], [1.15, -0.6], [-1.15, -2.1], [1.15, -2.1]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.36, 14), dk); w.rotation.z = Math.PI / 2; w.position.set(wx, 0.5, wz); w.castShadow = true; grp.add(w); }
    add(1.5, 0.16, 0.3, matS(0x2b6bff, { emissive: 0x2b6bff, ei: 1.8 }), 0, 2.2, 1.5); add(0.3, 0.16, 0.3, matS(0xff2b3d, { emissive: 0xff2b3d, ei: 1.8 }), 0, 2.2, 1.2);
    const alongZ = Math.abs(Math.cos(ry)) > 0.7;
    if (alongZ) m.addBox(x - 1.3, 0, z - 3.4, x + 1.3, 3.0, z + 3.4, 'metal'); else m.addBox(x - 3.4, 0, z - 1.3, x + 3.4, 3.0, z + 1.3, 'metal');
  }
  function crane(x, z) {
    const rd = matS(0xc8442e, { rough: 0.5, metal: 0.35 }), gm = matS(0x3a4048, { metal: 0.6, rough: 0.5 }), wh = matS(0xd9dde0, { rough: 0.5 });
    box(x, 1.4, z, 9.0, 2.8, 8.0, rd);
    for (const [ox, oz] of [[-3.4, -3.0], [3.4, -3.0], [-3.4, 3.0], [3.4, 3.0]]) box(x + ox, 14.5, z + oz, 1.0, 25, 1.0, rd);
    box(x, 27.4, z, 9.0, 1.2, 8.0, rd);
    box(x + 6.5, 28.6, z, 34, 1.2, 1.4, wh);                   // 前伸吊臂
    box(x - 5.0, 29.2, z, 8, 0.9, 1.4, wh);                     // 后配重臂
    box(x - 8.6, 28.8, z, 2.4, 1.6, 2.6, gm);
    box(x, 30.6, z, 4.2, 3.0, 3.6, matS(0xe8ebee, { rough: 0.5 }));       // 机房
    box(x + 1.5, 31.2, z + 1.86, 1.8, 1.0, 0.06, matS(0x1a2830, { rough: 0.2, metal: 0.4 }));
    const tx = x + 19, ty = 28.0;
    for (let i = 0; i < 3; i++) cyl(x + 23.2, z, 0.07, 0.07, ty - 12, (ty + 12) / 2, gm, 6);
    box(x + 23.2, 11.4, z, 2.4, 1.8, 6.0, rd); box(x + 23.2, 10.2, z, 2.2, 0.4, 5.6, gm);   // 吊具
    // 吊臂拉索
    for (const sx of [0.6, -0.6]) { const ca = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 14.5, 5), gm); ca.position.set(x + 17, 34.0, z + sx); ca.rotation.z = -1.05; g.add(ca); }
    m.addBox(x - 4.6, 0, z - 4.1, x + 4.6, 28, z + 4.1, 'metal');
  }
  function transformer(x, z) {
    box(x, 1.7, z, 3.6, 3.0, 2.8, matS(0x7e868e, { rough: 0.6, metal: 0.4 }));
    for (let i = -1; i <= 1; i++) { cyl(x + i * 1.1, z, 0.14, 0.2, 1.5, 3.9, matS(0xb9c2c8, { rough: 0.4 }), 8); ball(x + i * 1.1, 4.75, z, 0.16, matS(0xd9dde0, { rough: 0.4 })); }
    for (let i = 0; i < 4; i++) box(x - 1.35 + i * 0.9, 1.6, z + 1.45, 0.1, 2.4, 0.1, matS(0x40464e, { metal: 0.6 }));
    m.addBox(x - 1.9, 0, z - 1.5, x + 1.9, 3.6, z + 1.5, 'metal');
  }
  function containerYard(x, z, longX, tint) {
    if (longX) m._container(x, z, 5.2, 2.6, 2.5, tint); else m._container(x, z, 2.5, 2.6, 5.2, tint);
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ① 地形 + 区域地坪 + 路网
     ═══════════════════════════════════════════════════════════════════════ */
  // v2.2：地形 = map.js 的岛屿陆面（圆角矩形挤出体）；这里不再铺 1400×1400 沙地
  // 四区地坪
  pad(-150, -290, 150, -118, 0x868a90);                 // 北 · 航天基地
  pad(-130, -222, -62, -162, 0x7b7e83, { y: 0.02 });    // 发射区
  pad(118, -150, 292, 150, 0x8c897a);                   // 东 · 联合军事基地
  pad(130, -52, 180, -14, 0x7c7f84, { y: 0.02 });       // 停机坪
  pad(128, 78, 200, 134, 0xa8946a, { y: 0.016 });       // 靶场
  pad(-150, 118, 150, 292, 0x828487);                   // 南 · 港务工业区
  pad(-292, -150, -118, 150, 0x98948b);                 // 西 · 山脊新城
  pad(-250, 18, -165, 70, 0x5c7d48, { grass: true, y: 0.016 });   // 中央公园
  pad(200, -290, 292, -206, 0x9c8f6e);                  // NE 荒原
  pad(-292, 206, -200, 292, 0x6f7a4a, { grass: true, y: 0.014 }); // SW 农场
  pad(195, 205, 265, 260, 0x8c8c8a);                    // SE 变电站

  // 环城路（±104，宽 10m）
  road(-109, -109, 109, -99); road(-109, 99, 109, 109); road(-109, -99, -99, 109); road(99, -99, 109, 109);
  // 内城道路 → 环路的 8 条连接
  road(56, -104, 64, -82); road(-64, -104, -56, -82); road(56, 82, 64, 104); road(-64, 82, -56, 104);
  road(-104, -64, -82, -56); road(-104, 56, -82, 64); road(82, -64, 104, -56); road(82, 56, 104, 64);
  // 四条放射高速（宽 14m）
  road(-7, -306, 7, -82); road(-7, 82, 7, 306); road(-306, -7, -82, 7); road(82, -7, 306, 7);
  // 外环高速（±300，宽 12m）
  road(-306, -306, 306, -294); road(-306, 294, 306, 306); road(-306, -294, -294, 306); road(294, -294, 306, 306);

  /* ═══════════════════════════════════════════════════════════════════════
     ② 北 · 航天基地
     ═══════════════════════════════════════════════════════════════════════ */
  // 总装测试厂房（可进入，74×48m 巨型厂房）
  EB({
    x0: -140, z0: -286, x1: -66, z1: -238, h: 44, name: '总装测试厂房', sub: 'VEHICLE ASSEMBLY BUILDING · 垂直总装', accent: '#3ee6ff', facade: 0x9aa7b5,
    doorSide: 'east', doorPos: -262, floorColor: 0x4a5058,
    props: [
      { type: 'shelf', x: -138.5, z: -274, w: 1.0, d: 7.5, h: 3.6, rot: 0 },
      { type: 'shelf', x: -138.5, z: -250, w: 1.0, d: 7.5, h: 3.6, rot: 0 },
      { type: 'shelf', x: -124, z: -284.4, w: 8, d: 1.0, h: 3.4, rot: 0 },
      { type: 'box', x: -118, z: -262, w: 3.2, h: 2.6, d: 3.2, color: 0xd9dee4 },
      { type: 'box', x: -106, z: -250, w: 2.4, h: 2.0, d: 2.4, color: 0xc23b2e },
      { type: 'box', x: -98, z: -274, w: 2.8, h: 2.2, d: 2.8, color: 0xd9dee4 },
      { type: 'box', x: -124, z: -248, w: 2.0, h: 1.6, d: 2.0, color: 0xf0b429 },
      { type: 'counter', x: -70.5, z: -278, w: 1.0, d: 7, color: 0x35424e, top: 0x6fb6cc },
      { type: 'counter', x: -70.5, z: -244, w: 1.0, d: 7, color: 0x35424e, top: 0x6fb6cc },
      { type: 'desk', x: -86, z: -270, rot: Math.PI / 2, color: 0x3a4048 },
      { type: 'desk', x: -86, z: -254, rot: Math.PI / 2, color: 0x3a4048 },
      { type: 'desk', x: -96, z: -243, rot: 0, color: 0x3a4048 },
      { type: 'desk', x: -112, z: -243, rot: 0, color: 0x3a4048 },
    ],
    roof: { props: [{ type: 'ac', x: -130, z: -270, w: 2.4, d: 2.0 }, { type: 'ac', x: -80, z: -280, w: 2.4, d: 2.0 }, { type: 'tank', x: -100, z: -244 }], antenna: [-72, -280] },
  });
  L('vab_mil1', 'military', -136.4, -262, Math.PI / 2); L('vab_mil2', 'military', -136.4, -268, Math.PI / 2); L('vab_mil3', 'military', -136.4, -256, Math.PI / 2);
  L('vab_safe1', 'safe', -137.2, -283.0, 0); L('vab_safe2', 'safe', -73.2, -283.2, 0);
  L('vab_tool1', 'toolbox', -74.8, -274, Math.PI / 2); L('vab_tool2', 'toolbox', -74.8, -250, Math.PI / 2);
  L('vab_trash1', 'trash', -68.0, -240.0, 0.4); L('vab_drawer1', 'drawer', -86, -271.6, 0); L('vab_drawer2', 'drawer', -96, -244.6, 0);
  N(-68.0, -260.2, Math.PI / 2); N(-90, -262, 0.6);

  // 航天发射台（火箭 + 发射塔 + 避雷塔）
  rocket(-102, -193); launchTower(-86, -193, 1);
  for (const [tx2, tz2] of [[-122, -205], [-122, -181], [-82, -210]]) { cyl(tx2, tz2, 0.22, 0.32, 30, 15, matS(0x9aa2ac, { metal: 0.6, rough: 0.45 }), 8); ball(tx2, 30.3, tz2, 0.25, matS(0xff3d5a, { emissive: 0xff2040, ei: 1.8 })); m.addBox(tx2 - 0.4, 0, tz2 - 0.4, tx2 + 0.4, 26, tz2 + 0.4, 'metal'); }
  crate(-70, -168, 1.4, 1.2, 0x9a7a4a); crate(-66, -172, 1.2, 1.0, 0x8a6a3e);
  { const sg = m._signPlane('航天发射台 01', '#ff7a45', 9, 1.5, 'LAUNCH COMPLEX · 禁止靠近'); sg.position.set(-96, 4.2, -160.6); g.add(sg); }
  L('launch_mil1', 'military', -68.0, -170.2, 0.5, 0.15); L('launch_tool1', 'toolbox', -64.2, -178.0, Math.PI, 0.15);
  // 燃料储罐区
  tank(-134, -146, 4.2, 10, 0xd5d9dd); tank(-120, -146, 4.2, 10, 0xd5d9dd); tank(-106, -146, 4.2, 10, 0xd5d9dd);
  tank(-134, -132, 4.2, 9, 0xcfd8cf); tank(-120, -132, 4.2, 9, 0xcfd8cf); tank(-106, -132, 4.2, 9, 0xcfd8cf);
  box(-120, 0.35, -139, 34, 0.7, 0.5, matS(0x9aa2ac, { metal: 0.6 }));    // 输油管
  { const sg = m._signPlane('推进剂储罐区 · 易燃', '#ffd27a', 8, 1.3, 'FUEL FARM'); sg.position.set(-120, 10.8, -126.4); g.add(sg); }
  L('fuel_mil1', 'military', -98, -138, 0.3); L('fuel_tool1', 'toolbox', -128, -138.5, Math.PI / 2);

  // 航天指挥控制中心（可进入）
  EB({
    x0: 30, z0: -272, x1: 95, z1: -232, h: 26, name: '航天指挥控制中心', sub: 'MISSION CONTROL CENTER', accent: '#7dffb0', facade: 0xcfd8e0,
    doorSide: 'west', doorPos: -252, floorColor: 0x3c4652,
    props: [
      { type: 'desk', x: 44, z: -262, rot: 0, color: 0x2c343e }, { type: 'desk', x: 54, z: -262, rot: 0, color: 0x2c343e },
      { type: 'desk', x: 64, z: -262, rot: 0, color: 0x2c343e }, { type: 'desk', x: 74, z: -262, rot: 0, color: 0x2c343e },
      { type: 'desk', x: 44, z: -248, rot: Math.PI, color: 0x2c343e }, { type: 'desk', x: 54, z: -248, rot: Math.PI, color: 0x2c343e },
      { type: 'desk', x: 64, z: -248, rot: Math.PI, color: 0x2c343e }, { type: 'desk', x: 74, z: -248, rot: Math.PI, color: 0x2c343e },
      { type: 'counter', x: 60, z: -270.4, w: 10, d: 0.9, color: 0x35424e, top: 0x6fb6cc },
      { type: 'counter', x: 60, z: -233.6, w: 6, d: 0.9, color: 0x35424e, top: 0x6fb6cc },
      { type: 'shelf', x: 32.3, z: -267, w: 0.9, d: 5, h: 2.2, rot: 0 }, { type: 'shelf', x: 32.3, z: -238, w: 0.9, d: 5, h: 2.2, rot: 0 },
      { type: 'plant', x: 90.5, z: -235.5 }, { type: 'plant', x: 35, z: -236 },
    ],
    roof: { props: [{ type: 'ac', x: 40, z: -266, w: 2, d: 1.6 }, { type: 'ac', x: 84, z: -238, w: 2, d: 1.6 }], antenna: [90, -268] },
  });
  { const sg = m._signPlane('任务看板 · 神舟计划', '#7dffb0', 9, 1.7, 'LIVE TELEMETRY · 长征九号'); sg.position.set(94.6, 2.15, -252); sg.rotation.y = -Math.PI / 2; g.add(sg); }
  L('mcc_drawer1', 'drawer', 44, -263.4, 0); L('mcc_drawer2', 'drawer', 54, -263.4, 0); L('mcc_drawer3', 'drawer', 64, -263.4, 0); L('mcc_drawer4', 'drawer', 44, -246.6, 0); L('mcc_drawer5', 'drawer', 54, -246.6, 0);
  L('mcc_safe1', 'safe', 93.2, -268.2, 0); L('mcc_filecab1', 'filecab', 93.0, -236.0, 0); L('mcc_filecab2', 'filecab', 92.6, -240.0, 0);
  L('mcc_mil1', 'military', 34.0, -262.0, -Math.PI / 2); L('mcc_mil2', 'military', 34.0, -256.0, -Math.PI / 2); L('mcc_trash1', 'trash', 33.0, -234.0, 0.2);
  N(34.6, -254.6, 2.4); N(46, -258, 0); N(60, -244, Math.PI);

  // 航天科普馆（训练中心，可进入）
  EB({
    x0: 30, z0: -208, x1: 88, z1: -170, h: 15, name: '航天科普馆', sub: 'SPACE MUSEUM · 航天员训练中心', accent: '#b86bff', facade: 0xb7c3cf,
    doorSide: 'north', doorPos: 59, floorColor: 0x53505e,
    props: [
      { type: 'shelf', x: 40, z: -172.3, w: 4.0, d: 0.9, h: 2.4, rot: 0 }, { type: 'shelf', x: 52, z: -172.3, w: 4.0, d: 0.9, h: 2.4, rot: 0 },
      { type: 'shelf', x: 68, z: -172.3, w: 4.0, d: 0.9, h: 2.4, rot: 0 }, { type: 'shelf', x: 79, z: -172.3, w: 4.0, d: 0.9, h: 2.4, rot: 0 },
      { type: 'counter', x: 76, z: -180, w: 5, d: 1.0, color: 0x35424e, top: 0x8f7ad6 },
      { type: 'box', x: 42, z: -196, w: 2.2, h: 1.7, d: 2.2, color: 0xd9dee4 }, { type: 'box', x: 52, z: -199, w: 1.6, h: 1.2, d: 1.6, color: 0xc23b2e },
      { type: 'box', x: 42, z: -185, w: 1.8, h: 1.4, d: 1.8, color: 0x3e6fa0 }, { type: 'box', x: 76, z: -197, w: 2.2, h: 1.9, d: 2.2, color: 0xd9dee4 },
      { type: 'bed', x: 36.5, z: -182, rot: 0 }, { type: 'bed', x: 36.5, z: -190, rot: 0 },
      { type: 'desk', x: 66, z: -189, rot: Math.PI / 2, color: 0x2c343e }, { type: 'desk', x: 66, z: -201, rot: Math.PI / 2, color: 0x2c343e },
    ],
  });
  L('museum_tool1', 'toolbox', 33.0, -203, Math.PI / 2); L('museum_tool2', 'toolbox', 85.6, -176, -Math.PI / 2);
  L('museum_safe1', 'safe', 85.8, -205.6, 0); L('museum_filecab1', 'filecab', 33.0, -174.5, 0);
  L('museum_drawer1', 'drawer', 66, -190.6, 0); L('museum_trash1', 'trash', 82, -172.2, 0);
  L('museum_med1', 'medcab', 85.8, -200.0, -Math.PI / 2); L('museum_mil1', 'military', 84.6, -186.0, -Math.PI / 2);
  N(61.5, -180, Math.PI); N(48, -192, 0.8);

  // 深空测控雷达阵 + 站房
  radarDish(120, -262, 0.4, 1.0); radarDish(136, -230, 2.2, 1.15); radarDish(118, -206, 5.0, 0.9);
  EB({
    x0: 106, z0: -192, x1: 128, z1: -178, h: 5.5, name: '深空测控雷达站', sub: 'DSN-3 · 测控机房', accent: '#64ffda', facade: 0x6f7a82,
    doorSide: 'south', doorPos: 117, floorColor: 0x363c42,
    props: [
      { type: 'counter', x: 112, z: -189.6, w: 6, d: 0.9, color: 0x2e3a44, top: 0x62c8b8 },
      { type: 'shelf', x: 108.4, z: -184.4, w: 0.9, d: 5, h: 2.3, rot: 0 }, { type: 'shelf', x: 125.6, z: -184.4, w: 0.9, d: 5, h: 2.3, rot: 0 },
      { type: 'desk', x: 119, z: -184.6, rot: 0, color: 0x2e3a44 }, { type: 'box', x: 122.6, z: -189.6, w: 1.2, h: 1.1, d: 1.2, color: 0x56666e },
    ],
    roof: { props: [{ type: 'ac', x: 124.5, z: -188.8, w: 1.6, d: 1.4 }], antenna: [109, -188] },
  });
  L('radar_safe1', 'safe', 126.4, -189.6, 0); L('radar_file1', 'filecab', 106.7, -181.6, 0); L('radar_drawer1', 'drawer', 119, -186.2, 0);
  N(112.4, -186.4, 0.4); N(120.4, -186.6, Math.PI);
  crate(110, -174.6, 1.2, 1.0, 0x6a7480); crate(124, -174.4, 1.1, 0.9, 0x6a7480);
  L('radar_tool1', 'toolbox', 108.0, -175.2, 0); L('radar_tool2', 'toolbox', 126.0, -175.0, 0); L('radar_mil1', 'military', 116.0, -174.8, 0.2);
  N(120, -172.5, Math.PI);

  // 机库
  EB({
    x0: 100, z0: -166, x1: 142, z1: -138, h: 9, name: '机库 01', sub: 'HANGAR 01 · 陆航机库', accent: '#ffd27a', facade: 0x66716a,
    doorSide: 'south', doorPos: 121, floorColor: 0x3a3e44,
    props: [
      { type: 'shelf', x: 103.4, z: -152, w: 0.9, d: 9, h: 3.2, rot: 0 }, { type: 'shelf', x: 138.6, z: -152, w: 0.9, d: 9, h: 3.2, rot: 0 },
      { type: 'box', x: 112, z: -162, w: 2.2, h: 1.8, d: 2.2, color: 0x55605a }, { type: 'box', x: 132, z: -161, w: 2.0, h: 1.6, d: 2.0, color: 0x6a7480 },
      { type: 'box', x: 110, z: -144, w: 1.8, h: 1.5, d: 1.8, color: 0x8a7a4a }, { type: 'counter', x: 136.4, z: -146, w: 1.0, d: 5, color: 0x3a443c, top: 0x94a48c },
      { type: 'desk', x: 128, z: -143.4, rot: 0, color: 0x3a3f38 },
    ],
    roof: { props: [{ type: 'ac', x: 134, z: -160, w: 2.2, d: 1.8 }, { type: 'ac', x: 108, z: -160, w: 2.2, d: 1.8 }] },
  });
  box(121, 4.4, -137.74, 9.6, 0.9, 0.22, matS(0xd9b53a, { rough: 0.75, metal: 0.25 }));                  // 机库卷帘门罩（黄黑警示）
  for (const ox of [-4.9, 4.9]) box(121 + ox, 4.4, -137.74, 0.5, 1.3, 0.3, matS(0x23272c, { rough: 0.6, metal: 0.5 }));
  L('hangar_safe1', 'safe', 140.4, -163.8, 0); L('hangar_file1', 'filecab', 140.2, -141.6, 0); L('hangar_drawer1', 'drawer', 128, -144.9, 0);
  L('hangar_tool2', 'toolbox', 104.6, -160.0, -Math.PI / 2); L('hangar_med1', 'medcab', 104.6, -145.0, -Math.PI / 2); L('hangar_mat1', 'matpile', 136, -162, 0.2);
  N(124, -150, 0); N(130.4, -157, 0.8); N(115, -156, Math.PI);
  crate(104, -134.5, 1.6, 1.4, 0x6a7480); crate(108, -134.8, 1.2, 1.0, 0x8a7a4a); crate(134, -134.6, 1.8, 1.5, 0x6a7480);
  L('hangar_mil1', 'military', 120, -134.2, 0.05); L('hangar_mil2', 'military', 138, -134.0, -0.1); L('hangar_tool1', 'toolbox', 112.5, -134.4, 0.3);
  L('hangar_trash1', 'trash', 143.4, -146.0, 0.4);
  { const sg = m._signPlane('北区停车场', '#3ee6ff', 5, 1.0, 'P · NORTH BASE'); sg.position.set(40, 4.4, -122.4); g.add(sg); }
  for (let i = 0; i < 8; i++) box(22 + i * 5.2, 0.05, -126, 0.12, 0.08, 3.6, matS(0xe6e6e6, { rough: 0.8 }));   // 车位线
  // 门岗
  EB({
    x0: -24, z0: -124, x1: -14, z1: -116, h: 3.7, name: '航天基地 安检岗', sub: 'SECURITY CHECK', accent: '#7dffb0', facade: 0x767b74,
    doorSide: 'south', doorPos: -19, floorColor: 0x3b403c,
    props: [
      { type: 'counter', x: -19, z: -121.6, w: 5.6, d: 0.9, color: 0x3a443e, top: 0x8fc7a8 },
      { type: 'desk', x: -22.2, z: -117.6, rot: 0, color: 0x3a3f3c }, { type: 'shelf', x: -15.2, z: -118.6, w: 0.9, d: 2.6, h: 2.1, rot: 0 },
    ],
  });
  L('ng_safe1', 'safe', -15.6, -122.6, 0); L('ng_drawer1', 'drawer', -22.2, -118.8, 0); L('ng_tool1', 'toolbox', -22.8, -122.4, 0);
  N(-20.4, -118.4, 0); N(-16.4, -119.6, 0.5);
  N(-10.6, -114.5, 0.6); L('ng_trash1', 'trash', -16.2, -113.4, 0.3);

  /* ═══════════════════════════════════════════════════════════════════════
     ③ 东 · 联合军事基地
     ═══════════════════════════════════════════════════════════════════════ */
  // 联合指挥大楼（可进入）
  EB({
    x0: 205, z0: -58, x1: 262, z1: -12, h: 26, name: '联合指挥大楼', sub: 'JOINT HQ · 东部战区', accent: '#ffc23d', facade: 0x76828e,
    doorSide: 'west', doorPos: -35, floorColor: 0x3d4650,
    props: [
      { type: 'desk', x: 218, z: -48, rot: 0, color: 0x3a3226 }, { type: 'desk', x: 230, z: -48, rot: 0, color: 0x3a3226 },
      { type: 'desk', x: 242, z: -48, rot: 0, color: 0x3a3226 }, { type: 'desk', x: 254, z: -48, rot: 0, color: 0x3a3226 },
      { type: 'desk', x: 218, z: -24, rot: Math.PI, color: 0x3a3226 }, { type: 'desk', x: 230, z: -24, rot: Math.PI, color: 0x3a3226 },
      { type: 'desk', x: 242, z: -24, rot: Math.PI, color: 0x3a3226 }, { type: 'desk', x: 254, z: -24, rot: Math.PI, color: 0x3a3226 },
      { type: 'counter', x: 233, z: -56.6, w: 8, d: 0.9, color: 0x4a4436, top: 0xc9a25a },
      { type: 'counter', x: 256, z: -30, w: 1.0, d: 6, color: 0x4a4436, top: 0xc9a25a },
      { type: 'shelf', x: 207.5, z: -53, w: 0.9, d: 4, h: 2.4, rot: 0 }, { type: 'shelf', x: 207.5, z: -17, w: 0.9, d: 4, h: 2.4, rot: 0 },
      { type: 'box', x: 250, z: -34, w: 1.4, h: 1.2, d: 1.4, color: 0x4a5240 },
      { type: 'plant', x: 259.5, z: -55 }, { type: 'plant', x: 259.5, z: -15 },
    ],
    roof: { props: [{ type: 'ac', x: 212, z: -52, w: 2, d: 1.6 }, { type: 'ac', x: 252, z: -20, w: 2, d: 1.6 }, { type: 'tank', x: 250, z: -54 }], antenna: [259, -54] },
  });
  { const sg = m._signPlane('作战指挥大厅 · 兵力部署图', '#ffc23d', 9, 1.7, 'SECTOR EAST · 联合作战'); sg.position.set(261.6, 2.15, -35); sg.rotation.y = -Math.PI / 2; g.add(sg); }
  L('hq_safe1', 'safe', 259.4, -52.5, 0); L('hq_safe2', 'safe', 259.4, -19.5, 0);
  L('hq_filecab1', 'filecab', 259.2, -44.0, 0); L('hq_filecab2', 'filecab', 259.2, -26.0, 0);
  L('hq_drawer1', 'drawer', 218, -49.6, 0); L('hq_drawer2', 'drawer', 230, -49.6, 0); L('hq_drawer3', 'drawer', 242, -49.6, 0); L('hq_drawer4', 'drawer', 218, -22.4, 0);
  L('hq_mil1', 'military', 207.2, -44.0, -Math.PI / 2); L('hq_mil2', 'military', 207.2, -38.0, -Math.PI / 2); L('hq_mil3', 'military', 259.4, -32.0, 0);
  L('hq_trash1', 'trash', 255, -15.0, 0.4);
  N(208.6, -37.6, 1.4); N(224, -30, 0); N(236, -30, Math.PI);

  // 野战医院（可进入）
  EB({
    x0: 200, z0: -110, x1: 248, z1: -70, h: 12, name: '野战医院', sub: 'FIELD HOSPITAL · 军医站', accent: '#5dff8a', facade: 0xd6dee4,
    doorSide: 'south', doorPos: 224, floorColor: 0x7b858e,
    props: [
      { type: 'bed', x: 204.5, z: -106, rot: 0 }, { type: 'bed', x: 211.5, z: -106, rot: 0 }, { type: 'bed', x: 218.5, z: -106, rot: 0 },
      { type: 'bed', x: 204.5, z: -96, rot: 0 }, { type: 'bed', x: 211.5, z: -96, rot: 0 }, { type: 'bed', x: 218.5, z: -96, rot: 0 },
      { type: 'counter', x: 240, z: -72.2, w: 8, d: 1.0, color: 0xdfe6ea, top: 0x8fc7d8 },
      { type: 'shelf', x: 245.8, z: -104, w: 0.9, d: 5, h: 2.2, rot: 0 }, { type: 'shelf', x: 245.8, z: -88, w: 0.9, d: 5, h: 2.2, rot: 0 },
      { type: 'box', x: 233.5, z: -104, w: 1.2, h: 0.9, d: 1.2, color: 0xdfe6ea },
    ],
  });
  L('fh_med1', 'medcab', 201.9, -104, Math.PI / 2); L('fh_med2', 'medcab', 201.9, -90, Math.PI / 2); L('fh_med3', 'medcab', 234.5, -108.7, 0); L('fh_med4', 'medcab', 241.5, -108.7, 0);
  L('fh_safe1', 'safe', 245.8, -74.6, 0); L('fh_trash1', 'trash', 202.4, -72.4, 0.2); L('fh_drawer1', 'drawer', 238, -73.8, 0.2);
  N(222, -74, Math.PI); N(226, -74, Math.PI); N(213, -90, 0);

  // 兵营 A / B（可进入）
  EB({
    x0: 150, z0: -100, x1: 196, z1: -66, h: 9, name: '兵营 A', sub: 'BARRACKS A · 一营', accent: '#9ca3af', facade: 0x8a8272,
    doorSide: 'south', doorPos: 173, floorColor: 0x4a4a44,
    props: [
      { type: 'bed', x: 154, z: -96, rot: 0 }, { type: 'bed', x: 160.5, z: -96, rot: 0 }, { type: 'bed', x: 167, z: -96, rot: 0 }, { type: 'bed', x: 180, z: -96, rot: 0 }, { type: 'bed', x: 186.5, z: -96, rot: 0 },
      { type: 'bed', x: 153.5, z: -86, rot: 0 }, { type: 'bed', x: 153.5, z: -80, rot: 0 }, { type: 'bed', x: 153.5, z: -74, rot: 0 },
      { type: 'bed', x: 192.5, z: -86, rot: 0 }, { type: 'bed', x: 192.5, z: -80, rot: 0 }, { type: 'bed', x: 192.5, z: -74, rot: 0 },
      { type: 'box', x: 158, z: -68.2, w: 1.2, h: 1.9, d: 0.6, color: 0x5a6252 }, { type: 'box', x: 188, z: -68.2, w: 1.2, h: 1.9, d: 0.6, color: 0x5a6252 },
      { type: 'desk', x: 178, z: -84, rot: Math.PI, color: 0x3a3226 }, { type: 'desk', x: 167, z: -84, rot: 0, color: 0x3a3226 },
    ],
  });
  L('brA_mil1', 'military', 190.5, -92.0, 0); L('brA_mil2', 'military', 163, -68.6, 0); L('brA_drawer1', 'drawer', 178, -85.4, 0); L('brA_drawer2', 'drawer', 167, -82.6, 0); L('brA_trash1', 'trash', 191.2, -68.2, 0.4);
  N(172.5, -78, Math.PI); N(166, -90, 0.5);

  EB({
    x0: 150, z0: 18, x1: 196, z1: 52, h: 9, name: '兵营 B', sub: 'BARRACKS B · 二营', accent: '#9ca3af', facade: 0x8a8272,
    doorSide: 'north', doorPos: 173, floorColor: 0x4a4a44,
    props: [
      { type: 'bed', x: 160.5, z: 24, rot: 0 }, { type: 'bed', x: 167, z: 24, rot: 0 }, { type: 'bed', x: 180, z: 24, rot: 0 }, { type: 'bed', x: 186.5, z: 24, rot: 0 },
      { type: 'bed', x: 153.5, z: 35, rot: 0 }, { type: 'bed', x: 153.5, z: 41, rot: 0 }, { type: 'bed', x: 153.5, z: 47, rot: 0 },
      { type: 'bed', x: 192.5, z: 35, rot: 0 }, { type: 'bed', x: 192.5, z: 41, rot: 0 }, { type: 'bed', x: 192.5, z: 47, rot: 0 },
      { type: 'box', x: 158, z: 49.8, w: 1.2, h: 1.9, d: 0.6, color: 0x5a6252 }, { type: 'box', x: 188, z: 49.8, w: 1.2, h: 1.9, d: 0.6, color: 0x5a6252 },
      { type: 'desk', x: 168, z: 40, rot: 0, color: 0x3a3226 }, { type: 'desk', x: 178, z: 40, rot: Math.PI, color: 0x3a3226 },
    ],
  });
  L('brB_mil1', 'military', 190.5, 28.0, 0); L('brB_mil2', 'military', 163, 49.4, 0); L('brB_drawer1', 'drawer', 168, 41.6, 0); L('brB_drawer2', 'drawer', 178, 38.4, 0); L('brB_trash1', 'trash', 191.2, 49.4, 0.4);
  N(172.5, 30, Math.PI); N(162, 44, 0.6);

  // 军械库（可进入）
  EB({
    x0: 215, z0: 20, x1: 268, z1: 62, h: 11, name: '军械库', sub: 'ARMORY · 武器弹药', accent: '#ff7a45', facade: 0x6e6a62,
    doorSide: 'west', doorPos: 41, floorColor: 0x3e4440,
    props: [
      { type: 'shelf', x: 226, z: 22.2, w: 3.4, d: 0.9, h: 2.6, rot: 0 }, { type: 'shelf', x: 244, z: 22.2, w: 3.4, d: 0.9, h: 2.6, rot: 0 }, { type: 'shelf', x: 256, z: 22.2, w: 3.4, d: 0.9, h: 2.6, rot: 0 },
      { type: 'shelf', x: 226, z: 59.8, w: 3.4, d: 0.9, h: 2.6, rot: 0 }, { type: 'shelf', x: 244, z: 59.8, w: 3.4, d: 0.9, h: 2.6, rot: 0 }, { type: 'shelf', x: 258, z: 59.8, w: 3.4, d: 0.9, h: 2.6, rot: 0 },
      { type: 'counter', x: 240, z: 41, w: 2.0, d: 0.9, color: 0x4a5240, top: 0x6b7a52 }, { type: 'counter', x: 250, z: 41, w: 2.0, d: 0.9, color: 0x4a5240, top: 0x6b7a52 },
      { type: 'box', x: 263, z: 26, w: 1.6, h: 1.4, d: 1.6, color: 0x4a5240 }, { type: 'box', x: 263, z: 55, w: 1.6, h: 1.4, d: 1.6, color: 0x4a5240 }, { type: 'box', x: 233, z: 52, w: 1.4, h: 1.2, d: 1.4, color: 0x4a5240 },
    ],
  });
  L('arm_mil1', 'military', 216.2, 57, Math.PI / 2); L('arm_mil2', 'military', 216.2, 51, Math.PI / 2); L('arm_mil3', 'military', 234, 54.2, 0);
  L('arm_mil4', 'military', 259, 44, 0.2); L('arm_mil5', 'military', 247, 55.5, 0.5);
  L('arm_safe1', 'safe', 265.4, 34, 0); L('arm_safe2', 'safe', 265.4, 48, 0); L('arm_tool1', 'toolbox', 216.6, 28, Math.PI / 2);
  N(219.5, 39, 1.2); N(238, 47, 0); N(252, 36, Math.PI);

  // ═══════════ v2.3：军械库 · 金库隔间（门禁卡刷开）—— 东端隔出 16m×20m 的小金库，北墙 260 处装一扇读卡滑门 ═══════════
  {
    const wallM = matS(0x565b52, { rough: 0.9 }), wallM2 = matS(0x484c45, { rough: 0.92 });
    const H = 4.4, TH = 0.5, VZ = 42;
    // 北墙两段（中间 259→261 留 2m 门洞）；西墙 x=252 从 z=42 到 z=62；上方过梁
    box((252 + 259) / 2, H / 2, VZ, 259 - 252, H, TH, wallM); m.addBox(252, 0, VZ - TH / 2, 259, H, VZ + TH / 2, 'concrete');
    box((261 + 268) / 2, H / 2, VZ, 268 - 261, H, TH, wallM); m.addBox(261, 0, VZ - TH / 2, 268, H, VZ + TH / 2, 'concrete');
    box(252, H / 2, 52, TH, H, 20, wallM2); m.addBox(252 - TH / 2, 0, VZ + TH / 2, 252 + TH / 2, H, 62, 'concrete');
    box(260, (H + 2.6) / 2, VZ, 2.0, H - 2.6, TH, wallM2);
    // 门框 + 读卡器（红灯：未刷卡不能开）
    const steelF = matS(0x2e3238, { rough: 0.4, metal: 0.8 });
    box(258.96, 1.3, VZ, 0.12, 2.7, 0.68, steelF); box(261.04, 1.3, VZ, 0.12, 2.7, 0.68, steelF);
    box(261.22, 1.25, VZ - 0.42, 0.22, 0.34, 0.1, matS(0x14171b, { rough: 0.5, metal: 0.4 }));
    const ledMat = new THREE.MeshStandardMaterial({ color: 0xff3344, emissive: 0xff2233, emissiveIntensity: 1.6, roughness: 0.4 });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.03), ledMat); led.position.set(261.22, 1.36, VZ - 0.48); g.add(led);
    // 滑动门扇（整组挂在 doorG 上，刷卡后沿 +x 滑进右段墙里）
    const doorG = new THREE.Group(); doorG.position.set(260, 0, VZ); g.add(doorG);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.6, 0.16), matS(0x6f7883, { rough: 0.35, metal: 0.85 }));
    panel.position.set(0, 1.3, 0); panel.castShadow = true; panel.receiveShadow = true; doorG.add(panel);
    for (const yy of [0.42, 2.18]) { const st2 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.2), matS(0xe0b431, { rough: 0.5, metal: 0.4 })); st2.position.set(0, yy, 0); doorG.add(st2); }
    const sg = m._signPlane('金库重地', '#ffd27a', 1.7, 0.36, 'KEYCARD ONLY · 门禁卡刷卡进入', true); sg.position.set(260, 3.25, VZ - 0.28); sg.rotation.y = Math.PI; g.add(sg);   // 朝南（走廊侧）
    // 门扇碰撞盒（静态：开门时由客户端移除；地图碰撞 + Rapier 静态碰撞）
    const dbox = m.addBox(259.02, 0, VZ - 0.36, 260.98, 2.62, VZ + 0.36, 'metal');
    m.lockedDoors.push({ id: 'door_armory', name: '军械库 · 金库门', x: 260, z: VZ, yaw: 0, h: 2.6, panel: doorG, slide: 2.0, box: dbox, led, ledMat, open: false, k: 0 });
    // 金库里的重奖（大保险柜）+ 门外一只「安保工具箱」（固定带 1 张门禁卡，方便上手）
    L('arm_vault1', 'vaultsafe', 266.3, 58.5, -Math.PI / 2, 0.15, 'mil');
    m.lootSpots.push({ id: 'arm_keybox', kind: 'toolbox', x: 256.2, y: 0.15, z: 40.0, yaw: 0.35, region: 'mil', preset: true, items: [{ id: 'keycard', n: 1 }, { id: 'ammo_9mm', n: 24 }] });
  }

  // 停机坪 + 直升机 ×2
  heli(147, -33, 0); heli(164, -33, 0);
  {
    const ht = m._canvasTex(256, 256, (ctx, W, H) => {
      ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#3a3d42'; ctx.beginPath(); ctx.arc(W / 2, H / 2, 120, 0, 7); ctx.fill();
      ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(W / 2, H / 2, 108, 0, 7); ctx.stroke();
      ctx.fillStyle = '#f2f2f2'; ctx.font = '900 130px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('H', W / 2, H / 2 + 6);
    });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), new THREE.MeshStandardMaterial({ map: ht, transparent: true, roughness: 0.9 }));
    pl.rotation.x = -Math.PI / 2; pl.position.set(155.5, 0.035, -33); g.add(pl);
    for (const [dx, dz] of [[133, -22], [134.6, -22], [133, -24.6], [134.6, -24.6]]) { cyl(dx, dz, 0.32, 0.32, 0.95, 0.5, matS(0x3f6a4a, { rough: 0.6 }), 12); m.addBox(dx - 0.35, 0, dz - 0.35, dx + 0.35, 1.0, dz + 0.35, 'metal'); }
    const sg = m._signPlane('陆航停机坪', '#ffc23d', 6, 1.15, 'HELIPAD · 155.5'); sg.position.set(155, 3.6, -1.8); g.add(sg);
  }
  L('heli_mil1', 'military', 178, -20, 0.2); L('heli_tool1', 'toolbox', 131, -48, Math.PI / 2);

  // 靶场
  box(164, 0.9, 88, 62, 1.8, 1.8, matS(0x9a8a6a, { rough: 1 })); m.addBox(133, 0, 87.1, 195, 1.9, 88.9, 'sand');
  for (let i = 0; i < 6; i++) { const tx2 = 140 + i * 9.5, tz2 = 96 + (i % 2) * 9; box(tx2 - 0.5, 1.2, tz2, 0.08, 1.7, 0.08, matS(0x3a4048)); box(tx2 - 0.5, 1.8, tz2, 1.1, 1.2, 0.08, matS(0xf2ede0, { rough: 0.9 })); box(tx2 - 0.5, 1.8, tz2 + 0.05, 0.32, 0.32, 0.05, matS(0xd23a2e, { rough: 0.8 })); }
  crate(150, 118, 2.4, 1.0, 0xb7a37e); crate(170, 120, 2.4, 1.0, 0xb7a37e); crate(184, 110, 2.2, 1.0, 0xb7a37e);
  { const sg = m._signPlane('轻武器靶场', '#ffd27a', 6, 1.15, 'LIVE FIRE RANGE · 100M'); sg.position.set(164, 3.8, 133.4); g.add(sg); }
  L('range_tool1', 'toolbox', 132, 82, 0.2); L('range_trash1', 'trash', 196, 82.5, 0.4); L('range_mil1', 'military', 132, 130, 0.3); L('range_mil2', 'military', 196.5, 129.5, -0.2);
  N(142, 126, 0); N(160, 126, 0);

  // 哨塔 + 岗哨
  watchtower(122, -24); watchtower(122, 24);
  EB({
    x0: 122, z0: -20, x1: 132, z1: -9.6, h: 3.7, name: '军区门岗', sub: 'GATE HOUSE', accent: '#ffc23d', facade: 0x76766a,
    doorSide: 'south', doorPos: 127, floorColor: 0x3a3c34,
    props: [
      { type: 'counter', x: 126.4, z: -17.6, w: 5.4, d: 0.9, color: 0x3c3d32, top: 0xb9a25a },
      { type: 'shelf', x: 123.2, z: -13.6, w: 0.9, d: 4, h: 2.1, rot: 0 },
    ],
  });
  box(127, 5.0, -14.8, 11.2, 0.32, 11.2, matS(0x4f5a3c, { rough: 0.92 }));                  // 平顶雨棚（粗粝迷彩绿）
  L('eg_safe1', 'safe', 130.6, -18.4, 0); L('eg_drawer1', 'drawer', 130.6, -16.2, 0.2); L('eg_mil1', 'military', 124.0, -17.0, 0);
  N(126, -15.4, Math.PI); N(128.6, -15.8, 3.0);
  box(122, 1.0, 11.0, 0.5, 0.9, 0.5, matS(0xd23a2e, { rough: 0.6 })); box(122, 0.9, 16.0, 0.5, 0.9, 0.5, matS(0xd23a2e, { rough: 0.6 })); box(122, 1.25, 13.5, 0.16, 0.16, 5.6, matS(0xf2f2f2, { emissive: 0x333333 }));
  N(126, -8.0, 0); N(126, 8.0, Math.PI);
  L('eg_trash1', 'trash', 136, -14, 0.3);

  /* ═══════════════════════════════════════════════════════════════════════
     ④ 南 · 港务工业区
     ═══════════════════════════════════════════════════════════════════════ */
  // 物流仓库 A（可进入，80×56m）
  EB({
    x0: -138, z0: 150, x1: -58, z1: 206, h: 14, name: '物流仓库 A', sub: 'WAREHOUSE A · 港务一仓', accent: '#ffb648', facade: 0x8f9298,
    doorSide: 'east', doorPos: 178, floorColor: 0x474c52,
    props: [
      { type: 'shelf', x: -124, z: 158, w: 1.0, d: 5, h: 3.4, rot: 0 }, { type: 'shelf', x: -124, z: 168, w: 1.0, d: 5, h: 3.4, rot: 0 }, { type: 'shelf', x: -124, z: 190, w: 1.0, d: 5, h: 3.4, rot: 0 }, { type: 'shelf', x: -124, z: 200, w: 1.0, d: 5, h: 3.4, rot: 0 },
      { type: 'shelf', x: -100, z: 158, w: 1.0, d: 5, h: 3.4, rot: 0 }, { type: 'shelf', x: -100, z: 168, w: 1.0, d: 5, h: 3.4, rot: 0 }, { type: 'shelf', x: -100, z: 190, w: 1.0, d: 5, h: 3.4, rot: 0 }, { type: 'shelf', x: -100, z: 200, w: 1.0, d: 5, h: 3.4, rot: 0 },
      { type: 'box', x: -70, z: 155, w: 2.2, h: 1.8, d: 2.2, color: 0xa8895a }, { type: 'box', x: -70, z: 201, w: 2.4, h: 2.0, d: 2.4, color: 0xa8895a },
      { type: 'box', x: -114, z: 182, w: 1.8, h: 1.5, d: 1.8, color: 0x9a7a4a },
      { type: 'counter', x: -60.6, z: 160, w: 1.0, d: 8, color: 0x5a4632, top: 0xc9a25a }, { type: 'counter', x: -60.6, z: 196, w: 1.0, d: 8, color: 0x5a4632, top: 0xc9a25a },
    ],
  });
  L('whA_tool1', 'toolbox', -136.6, 162, Math.PI / 2); L('whA_tool2', 'toolbox', -136.6, 192, Math.PI / 2); L('whA_tool3', 'toolbox', -110, 154.4, 0); L('whA_tool4', 'toolbox', -82, 154.4, 0);
  L('whA_mil1', 'military', -134.6, 203.2, 0.4); L('whA_mil2', 'military', -64, 203.4, -0.2);
  L('whA_mat1', 'matpile', -82, 190, 0);
  L('whA_safe1', 'safe', -135.6, 153.0, 0);
  L('whA_trash1', 'trash', -60, 152.2, 0.3); L('whA_trash2', 'trash', -104, 203.2, -0.3);
  L('whA_med1', 'medcab', -80.4, 152.4, 0);
  N(-62, 176, Math.PI / 2); N(-110, 178, 0); N(-108, 162, 0.5);

  // 物流仓库 B（可进入）
  EB({
    x0: -138, z0: 218, x1: -58, z1: 268, h: 14, name: '物流仓库 B', sub: 'WAREHOUSE B · 港务二仓', accent: '#ffb648', facade: 0x8f9298,
    doorSide: 'east', doorPos: 243, floorColor: 0x474c52,
    props: [
      { type: 'shelf', x: -124, z: 226, w: 1.0, d: 5, h: 3.4, rot: 0 }, { type: 'shelf', x: -124, z: 236, w: 1.0, d: 5, h: 3.4, rot: 0 }, { type: 'shelf', x: -124, z: 254, w: 1.0, d: 5, h: 3.4, rot: 0 },
      { type: 'shelf', x: -98, z: 226, w: 1.0, d: 5, h: 3.4, rot: 0 }, { type: 'shelf', x: -98, z: 236, w: 1.0, d: 5, h: 3.4, rot: 0 }, { type: 'shelf', x: -98, z: 254, w: 1.0, d: 5, h: 3.4, rot: 0 },
      { type: 'shelf', x: -72, z: 226, w: 1.0, d: 5, h: 3.4, rot: 0 }, { type: 'shelf', x: -72, z: 260, w: 1.0, d: 5, h: 3.4, rot: 0 },
      { type: 'box', x: -68, z: 233, w: 2.4, h: 2.0, d: 2.4, color: 0xa8895a }, { type: 'box', x: -118, z: 260, w: 2.2, h: 1.8, d: 2.2, color: 0x9a7a4a }, { type: 'box', x: -112, z: 222, w: 1.8, h: 1.5, d: 1.8, color: 0xa8895a },
    ],
  });
  L('whB_tool1', 'toolbox', -136.6, 222, Math.PI / 2); L('whB_tool2', 'toolbox', -136.6, 256, Math.PI / 2); L('whB_tool3', 'toolbox', -112, 244, 0);
  L('whB_mat1', 'matpile', -88, 246, 0); L('whB_mat2', 'matpile', -80, 232, Math.PI / 2);
  L('whB_trash1', 'trash', -60, 222.4, 0.3); L('whB_trash2', 'trash', -120, 264.5, 0.3);
  L('whB_mil1', 'military', -66, 263.2, 0); L('whB_safe1', 'safe', -135.6, 264.6, 0);
  N(-64, 244, Math.PI / 2); N(-90, 242, 0.4);

  // 港务调度中心（可进入）
  EB({
    x0: 28, z0: 125, x1: 78, z1: 155, h: 12, name: '港务调度中心', sub: 'PORT DISPATCH CENTER', accent: '#3ee6ff', facade: 0x8493a0,
    doorSide: 'north', doorPos: 53, floorColor: 0x3f4852,
    props: [
      { type: 'desk', x: 38, z: 146, rot: 0, color: 0x2c343e }, { type: 'desk', x: 48, z: 146, rot: 0, color: 0x2c343e },
      { type: 'desk', x: 60, z: 146, rot: 0, color: 0x2c343e }, { type: 'desk', x: 70, z: 146, rot: 0, color: 0x2c343e },
      { type: 'counter', x: 38, z: 130.2, w: 8, d: 1.0, color: 0x35424e, top: 0x6fb6cc }, { type: 'counter', x: 68, z: 130.2, w: 6, d: 1.0, color: 0x35424e, top: 0x6fb6cc },
      { type: 'shelf', x: 75.8, z: 139, w: 0.9, d: 7, h: 2.2, rot: 0 }, { type: 'shelf', x: 30.4, z: 140, w: 0.9, d: 5, h: 2.2, rot: 0 },
      { type: 'plant', x: 32, z: 152 }, { type: 'plant', x: 74, z: 128 },
    ],
  });
  { const sg = m._signPlane('港区泊位调度图', '#3ee6ff', 8, 1.7, 'BERTH 1-6 · 潮汐表'); sg.position.set(77.6, 2.2, 140); sg.rotation.y = -Math.PI / 2; g.add(sg); }
  L('port_drawer1', 'drawer', 38, 147.6, 0); L('port_drawer2', 'drawer', 48, 147.6, 0); L('port_drawer3', 'drawer', 60, 147.6, 0); L('port_drawer4', 'drawer', 70, 147.6, 0);
  L('port_filecab1', 'filecab', 30.6, 152.0, 0); L('port_safe1', 'safe', 76.2, 131.0, 0); L('port_trash1', 'trash', 31.0, 127.4, 0.3);
  L('port_tool1', 'toolbox', 77.0, 151.5, -Math.PI / 2); L('port_med1', 'medcab', 53, 128.0, 0);
  N(50, 138, Math.PI); N(56, 136, 0); N(66, 138, Math.PI);

  // 集装箱堆场
  const CT = [0x2f6f9e, 0x9e4633, 0x3f8f5a, 0xc79a2a, 0x7a5a9e, 0xcfd3d8];
  [42, 54, 66, 78, 90, 102, 114].forEach((cx, i) => containerYard(cx, 172, true, CT[i % 6]));
  [[42, 184], [54, 184], [90, 184], [114, 184]].forEach(([cx, cz], i) => containerYard(cx, cz, i % 2 === 0, CT[(i + 2) % 6]));
  [[60, 258], [72, 258], [96, 258], [120, 258]].forEach(([cx, cz], i) => containerYard(cx, cz, false, CT[(i + 4) % 6]));
  [[84, 270], [96, 270], [108, 270]].forEach(([cx, cz], i) => containerYard(cx, cz, true, CT[(i + 1) % 6]));
  { const sg = m._signPlane('集装箱堆场', '#ffb648', 6, 1.15, 'CONTAINER YARD · 1-6'); sg.position.set(78, 4.0, 168.4); g.add(sg); }
  L('yard_mat1', 'matpile', 48, 190, 0); L('yard_mat2', 'matpile', 90, 191, 0);
  L('yard_mil1', 'military', 120, 178, 0.4); L('yard_tool1', 'toolbox', 48, 265, 0.2); L('yard_trash1', 'trash', 36, 210, 0.3); L('yard_trash2', 'trash', 126, 266, 0.2);
  N(48, 178, 0.5); N(96, 190, Math.PI);

  // 塔吊 ×2
  crane(52, 278); crane(100, 278);
  { const sg = m._signPlane('港口 · 集装箱码头', '#ffb648', 8, 1.4, 'CONTAINER TERMINAL'); sg.position.set(76, 5.0, 286.0); g.add(sg); }

  // 港区加油站（雨棚 + 油泵 + 便利店）
  {
    const pm = matS(0x9aa2ac, { metal: 0.5, rough: 0.5 });
    for (const [cx, cz] of [[98, 130], [124, 130], [98, 146], [124, 146]]) { box(cx, 2.6, cz, 0.4, 5.2, 0.4, pm); m.addBox(cx - 0.25, 0, cz - 0.25, cx + 0.25, 5.2, cz + 0.25, 'metal'); }
    box(111, 5.45, 138, 30, 0.5, 20, matS(0xe4e6e8, { rough: 0.6 }), 0);
    box(111, 5.75, 138, 30, 0.12, 2.2, matS(0xd23a2e, { rough: 0.5 }));
    for (const px of [105, 117]) { box(px, 0.12, 138, 4.4, 0.24, 1.4, matS(0x8a8f96, { rough: 0.8 })); m.addBox(px - 2.2, 0, 137.3, px + 2.2, 0.26, 138.7, 'concrete'); box(px, 1.0, 138, 0.9, 1.6, 0.5, matS(0xd23a2e, { rough: 0.5, metal: 0.2 })); box(px, 1.55, 137.73, 0.6, 0.35, 0.06, matS(0x8fd3ff, { emissive: 0x3a8fd0, ei: 0.8 })); m.addBox(px - 0.48, 0, 137.7, px + 0.48, 1.8, 138.3, 'metal'); }
    EB({
      x0: 108, z0: 126, x1: 118, z1: 132, h: 3.9, name: '港区加油站', sub: 'GAS · 便利店', accent: '#ffd27a', facade: 0xb2ab99,
      doorSide: 'south', doorPos: 113, floorColor: 0x45413a,
      shop: { name: '港区加油站', icon: '⛽', style: 'led', bg: '#260c0c', accent: '#d23a2e', tag: 'PORT GAS · 港区加油站', est: '24H 加油', window: ['92# / 95# 汽油', '柴油 · 机油', '便利店', '免费打水'] },
      shopStyle: { floor: 'diamond', ceil: 'exposed', lamp: 'tube', light: 0xfff1dc },
      props: [
        { type: 'shelf', x: 109.3, z: 129, w: 0.9, d: 4.4, h: 2.1, rot: 0 }, { type: 'shelf', x: 116.7, z: 129, w: 0.9, d: 4.4, h: 2.1, rot: 0 },
        { type: 'counter', x: 113, z: 127.1, w: 5, d: 0.8, color: 0x4a4034, top: 0xc9a25a },
        { type: 'cashReg', x: 114.4, z: 127.1, y: 1.34, rot: Math.PI },
        { type: 'fridge', x: 116.5, z: 130.0, rot: Math.PI / 2, w: 1.2, d: 0.7, h: 1.95 },
        { type: 'freezer', x: 109.4, z: 130.2, rot: Math.PI / 2, w: 1.4, d: 0.8 },
        { type: 'poster', x: 113, z: 126.35, rot: 0, y: 2.55, key: 'pgas', w: 1.8, h: 0.7, title: '港区加油站', text: ['92# / 95# · 柴油 · 机油'], bg: '#260c0c', accent: '#d23a2e', emoji: '⛽' },
      ],
    });
    L('gas_safe1', 'safe', 115.6, 131.0, Math.PI);   // v2.8：保险柜原在门洞正后方挡住入口，挪到货架旁 L('gas_drawer1', 'drawer', 111.4, 128.0, 0); L('gas_file1', 'filecab', 108.8, 131.0, Math.PI);
    N(114.2, 128.8, Math.PI, 'stand', '加油站收银员'); N(112.0, 129.8, 0.7, 'stand', '过路司机'); N(108.9, 128.4, 1.6, 'stand', '货车司机');
    L('gas_trash1', 'trash', 112.5, 133.5, 0.3); L('gas_tool1', 'toolbox', 100.2, 141.5, Math.PI / 2); L('gas_mil1', 'military', 120.5, 133.2, -0.4);
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ⑤ 西 · 山脊新城
     ═══════════════════════════════════════════════════════════════════════ */
  // 市立医院（可进入）
  EB({
    x0: -255, z0: -120, x1: -205, z1: -72, h: 17, name: '市立医院', sub: 'CITY HOSPITAL · 急诊 24H', accent: '#5dff8a', facade: 0xd6dee4,
    doorSide: 'south', doorPos: -230, floorColor: 0x7b858e,
    props: [
      { type: 'bed', x: -251, z: -114, rot: 0 }, { type: 'bed', x: -244, z: -114, rot: 0 }, { type: 'bed', x: -237, z: -114, rot: 0 },
      { type: 'bed', x: -251, z: -100, rot: 0 }, { type: 'bed', x: -244, z: -100, rot: 0 }, { type: 'bed', x: -237, z: -100, rot: 0 },
      { type: 'bed', x: -251, z: -86, rot: 0 }, { type: 'bed', x: -244, z: -86, rot: 0 },
      { type: 'counter', x: -216, z: -76.6, w: 10, d: 1.0, color: 0xdfe6ea, top: 0x8fc7d8 },
      { type: 'shelf', x: -207.4, z: -110, w: 0.9, d: 6, h: 2.4, rot: 0 }, { type: 'shelf', x: -207.4, z: -90, w: 0.9, d: 6, h: 2.4, rot: 0 },
      { type: 'box', x: -228, z: -110, w: 1.4, h: 1.2, d: 1.4, color: 0xdfe6ea },
    ],
    roof: { props: [{ type: 'ac', x: -250, z: -116, w: 2, d: 1.6 }, { type: 'ac', x: -212, z: -116, w: 2, d: 1.6 }], antenna: [-250, -116] },
  });
  L('ch_med1', 'medcab', -253.6, -93, Math.PI / 2); L('ch_med2', 'medcab', -253.6, -78, Math.PI / 2); L('ch_med3', 'medcab', -214, -118.7, 0); L('ch_med4', 'medcab', -222, -118.7, 0);
  L('ch_safe1', 'safe', -206.4, -116.4, 0); L('ch_trash1', 'trash', -206.6, -74.4, 0.3); L('ch_filecab1', 'filecab', -253.4, -108.0, 0); L('ch_drawer1', 'drawer', -218, -78.2, 0.2);
  N(-228, -76.6, Math.PI); N(-224, -76.6, Math.PI); N(-240, -94, 0);

  // 警察局（可进入 · 有金库/枪柜/保险柜）
  EB({
    x0: -190, z0: -66, x1: -138, z1: -20, h: 13, name: '山脊新城警察局', sub: 'POLICE DEPT · 110', accent: '#4d9bff', facade: 0x8b98a8,
    doorSide: 'east', doorPos: -43, floorColor: 0x3f4750,
    props: [
      { type: 'desk', x: -180, z: -56, rot: 0, color: 0x2c343e }, { type: 'desk', x: -170, z: -56, rot: 0, color: 0x2c343e },
      { type: 'desk', x: -180, z: -30, rot: Math.PI, color: 0x2c343e }, { type: 'desk', x: -170, z: -30, rot: Math.PI, color: 0x2c343e },
      { type: 'desk', x: -156, z: -44, rot: Math.PI / 2, color: 0x2c343e },
      { type: 'counter', x: -140.6, z: -57, w: 1.0, d: 8, color: 0x46535f, top: 0xc9a25a }, { type: 'counter', x: -140.6, z: -28, w: 1.0, d: 8, color: 0x46535f, top: 0xc9a25a },
      { type: 'shelf', x: -152, z: -64.4, w: 4, d: 0.9, h: 2.2, rot: 0 }, { type: 'shelf', x: -152, z: -21.6, w: 4, d: 0.9, h: 2.2, rot: 0 },
      { type: 'box', x: -176, z: -63.4, w: 1.2, h: 1.0, d: 0.8, color: 0x3a4a5a },
      { type: 'plant', x: -143, z: -63 }, { type: 'plant', x: -143, z: -23 },
    ],
  });
  L('pd_drawer1', 'drawer', -180, -57.6, 0); L('pd_drawer2', 'drawer', -170, -57.6, 0); L('pd_drawer3', 'drawer', -180, -28.4, 0); L('pd_drawer4', 'drawer', -170, -28.4, 0);
  L('pd_filecab1', 'filecab', -188.6, -26.0, 0); L('pd_filecab2', 'filecab', -188.6, -32.0, 0);
  L('pd_safe1', 'safe', -188.4, -61.0, 0); L('pd_safe2', 'safe', -162, -22.4, 0);
  L('pd_mil1', 'military', -188.4, -44.0, -Math.PI / 2); L('pd_mil2', 'military', -188.4, -49.0, -Math.PI / 2); L('pd_trash1', 'trash', -139.8, -22.6, 0.3);
  N(-142.4, -46.2, Math.PI / 2); N(-166, -44, 0.9); N(-174, -44, -0.9); N(-150, -58, 0.3);

  // 购物中心（可进入）
  EB({
    x0: -288, z0: -62, x1: -220, z1: -14, h: 15, name: '山脊购物中心', sub: 'RIDGE MALL · 1F 超市', accent: '#ff3d81', facade: 0xa9a0b8,
    doorSide: 'east', doorPos: -38, floorColor: 0x565064,
    shop: LEGACY_SHOP['山脊购物中心'], shopStyle: { floor: 'tileIvory', ceil: 'coffer', lamp: 'panel', light: 0xffe9f4 },
    props: [
      { type: 'shelf', x: -282, z: -54, w: 1.0, d: 5, h: 2.4, rot: 0 }, { type: 'shelf', x: -272, z: -54, w: 1.0, d: 5, h: 2.4, rot: 0 }, { type: 'shelf', x: -262, z: -54, w: 1.0, d: 5, h: 2.4, rot: 0 }, { type: 'shelf', x: -252, z: -54, w: 1.0, d: 5, h: 2.4, rot: 0 },
      { type: 'shelf', x: -282, z: -22, w: 1.0, d: 5, h: 2.4, rot: 0 }, { type: 'shelf', x: -272, z: -22, w: 1.0, d: 5, h: 2.4, rot: 0 }, { type: 'shelf', x: -262, z: -22, w: 1.0, d: 5, h: 2.4, rot: 0 }, { type: 'shelf', x: -252, z: -22, w: 1.0, d: 5, h: 2.4, rot: 0 },
      { type: 'shelf', x: -236, z: -56, w: 1.0, d: 5, h: 2.4, rot: 0 }, { type: 'shelf', x: -236, z: -47, w: 1.0, d: 5, h: 2.4, rot: 0 }, { type: 'shelf', x: -236, z: -29, w: 1.0, d: 5, h: 2.4, rot: 0 }, { type: 'shelf', x: -236, z: -20, w: 1.0, d: 5, h: 2.4, rot: 0 },
      { type: 'counter', x: -224.6, z: -55, w: 1.0, d: 8, color: 0x5a4632, top: 0xd9a55a },
      { type: 'box', x: -268, z: -36, w: 1.8, h: 1.5, d: 1.8, color: 0xff8fb0 }, { type: 'box', x: -244, z: -36, w: 1.6, h: 1.3, d: 1.6, color: 0xffd27a },
      { type: 'desk', x: -228, z: -24, rot: Math.PI / 2, color: 0x3a3226 },
      { type: 'freezer', x: -278, z: -38, rot: 0, w: 1.7, d: 0.85 }, { type: 'fridge', x: -258, z: -60.8, rot: 0, w: 1.3, d: 0.72, h: 2.05 },
      { type: 'fridge', x: -255, z: -60.8, rot: 0, w: 1.3, d: 0.72, h: 2.05 },
      { type: 'cashReg', x: -224.6, z: -51.0, y: 1.36, rot: -Math.PI / 2 },
      { type: 'mannequin', x: -268, z: -24, rot: 0, color: 0xff5a9a, pants: 0x2a2f3a }, { type: 'mannequin', x: -265.6, z: -24, rot: 0, color: 0x5fa8ff, pants: 0x2a2f3a },
      { type: 'displayCase', x: -274, z: -24, rot: 0, w: 1.8, d: 0.6, h: 1.0, color: 0x5a2a4a },
      { type: 'poster', x: -286.5, z: -38, rot: Math.PI / 2, y: 3.2, key: 'ridge', w: 4.0, h: 1.2, title: '山脊购物中心 · 1F 超市', text: ['生鲜 · 百货 · 服装 · 美妆', '会员日全场 9 折'], bg: '#2a0d24', accent: '#ff3d81', emoji: '🛍' },
    ],
  });
  L('mall_tool1', 'toolbox', -286.4, -46, Math.PI / 2); L('mall_tool2', 'toolbox', -286.4, -30, Math.PI / 2);
  L('mall_safe1', 'safe', -286.0, -60.4, 0); L('mall_safe2', 'safe', -246, -60.8, 0);
  L('mall_drawer1', 'drawer', -229.6, -24, 0.1); L('mall_drawer2', 'drawer', -224.6, -31.0, 0.4);
  L('mall_trash1', 'trash', -222.4, -18.0, 0.4); L('mall_trash2', 'trash', -236.0, -61.0, 0.2); L('mall_med1', 'medcab', -270, -60.8, 0);
  N(-224.4, -40, -Math.PI / 2, 'stand', '超市收银员'); N(-246, -44, 0, 'stand', '超市理货员'); N(-266, -36, Math.PI, 'stand', '专柜导购'); N(-230, -22, 0.8, 'stand', '顾客'); N(-274, -28, 0.4, 'stand', '逛街的居民'); N(-240, -28, -0.6, 'stand', '顾客');

  // 中央公园（草地 / 池塘 / 树 / 长椅 / 步道）
  {
    const pondMat = new THREE.MeshStandardMaterial({ color: 0x2f6f96, roughness: 0.12, metalness: 0.45, emissive: 0x0d2a3d, ei: 0.35 });
    const rim = cyl(-205, 46, 8.5, 8.7, 0.22, 0.12, matS(0x9a9a92, { rough: 0.9 }), 28);
    const water = new THREE.Mesh(new THREE.CircleGeometry(7.9, 28), pondMat); water.rotation.x = -Math.PI / 2; water.position.set(-205, 0.2, 46); g.add(water);
    m.addBox(-212.6, 0, 38.4, -197.4, 0.5, 53.6, 'concrete');
    plane(-207, 18, -203, 37, 0.03, matS(0xb9b3a6, { rough: 0.95 })); plane(-207, 55, -203, 70, 0.03, matS(0xb9b3a6, { rough: 0.95 }));
    plane(-250, 24, -213, 27.6, 0.03, matS(0xb9b3a6, { rough: 0.95 })); plane(-197, 24, -165, 27.6, 0.03, matS(0xb9b3a6, { rough: 0.95 }));
    [[-242, 32], [-232, 40], [-222, 30], [-180, 34], [-172, 42], [-175, 62], [-190, 64], [-216, 64], [-236, 62], [-244, 55], [-190, 34], [-226, 56]].forEach(([tx2, tz2], i) => tree(tx2, tz2, 0.95 + (i % 3) * 0.18));
    bench(-192, 40, Math.PI / 2); bench(-218, 40, -Math.PI / 2); bench(-206, 31, 0); bench(-206, 61, Math.PI);
    L('park_trash1', 'trash', -247, 21, 0.3); L('park_trash2', 'trash', -170, 67, 0.3); L('park_tool1', 'toolbox', -177, 64, 0.3);
    L('park_mil1', 'military', -240, 64, 0.2);
    N(-196, 42, Math.PI / 2); N(-216, 50, 0.9); N(-188, 34, -0.6);
  }

  // 消防局（可进入）+ 消防车 ×2
  EB({
    x0: -285, z0: 80, x1: -232, z1: 115, h: 10, name: '山脊消防局', sub: 'FIRE DEPT · 119', accent: '#ff5a3c', facade: 0xb8564c,
    doorSide: 'east', doorPos: 97, floorColor: 0x50504e,
    props: [
      { type: 'box', x: -281, z: 85, w: 1.6, h: 2.0, d: 1.2, color: 0x2f3a44 }, { type: 'box', x: -281, z: 93, w: 1.6, h: 2.0, d: 1.2, color: 0x2f3a44 },
      { type: 'box', x: -281, z: 101, w: 1.6, h: 2.0, d: 1.2, color: 0x2f3a44 }, { type: 'box', x: -281, z: 109, w: 1.6, h: 2.0, d: 1.2, color: 0x2f3a44 },
      { type: 'shelf', x: -248, z: 82.6, w: 7, d: 0.9, h: 2.2, rot: 0 },
      { type: 'counter', x: -235.4, z: 106, w: 1.0, d: 8, color: 0x5a4632, top: 0xd9a55a },
      { type: 'desk', x: -262, z: 108, rot: 0, color: 0x3a3226 }, { type: 'desk', x: -252, z: 108, rot: 0, color: 0x3a3226 },
    ],
  });
  L('fd_tool1', 'toolbox', -283.2, 90, Math.PI / 2); L('fd_tool2', 'toolbox', -283.2, 104, Math.PI / 2); L('fd_safe1', 'safe', -283.4, 112.4, 0); L('fd_trash1', 'trash', -234.2, 82.6, 0.3);
  L('fd_drawer1', 'drawer', -262, 109.6, 0); L('fd_mil1', 'military', -246, 111.6, 0.3);
  N(-236.4, 99.4, Math.PI / 2); N(-250, 92, 0);
  fireTruck(-225, 89, 0); fireTruck(-225, 105, 0);

  // 公寓（装饰楼，补天际线）
  EB({
    x0: -200, z0: 80, x1: -158, z1: 118, h: 27, name: '山脊公寓', sub: 'RESIDENCES · 1F 大堂', accent: '#ff9ad5', facade: 0x7d7686,
    doorSide: 'south', doorPos: -179, floorColor: 0x4a4452,
    props: [
      { type: 'counter', x: -168, z: 83, w: 8, d: 1.0, color: 0x4a3f52, top: 0xd9c8b0 },
      { type: 'desk', x: -192, z: 86, rot: 0, color: 0x4a3f52 }, { type: 'desk', x: -192, z: 98, rot: 0, color: 0x4a3f52 },
      { type: 'shelf', x: -160.0, z: 92, w: 0.9, d: 5, h: 2.3, rot: 0 }, { type: 'shelf', x: -160.0, z: 104, w: 0.9, d: 5, h: 2.3, rot: 0 },
      { type: 'bed', x: -197.6, z: 110, rot: 0 }, { type: 'bed', x: -190, z: 110, rot: 0 },
      { type: 'plant', x: -162.5, z: 116.5 }, { type: 'plant', x: -162.5, z: 81.5 },
      { type: 'box', x: -180, z: 112, w: 1.6, h: 1.4, d: 1.6, color: 0x8a6a4a },
    ],
    roof: { props: [{ type: 'tank', x: -192, z: 88 }, { type: 'ac', x: -168, z: 86, w: 2, d: 1.6 }, { type: 'ac', x: -168, z: 110, w: 2, d: 1.6 }] },
  });
  L('aptA_safe1', 'safe', -197.8, 83.6, 0); L('aptA_drawer1', 'drawer', -192, 87.6, 0); L('aptA_drawer2', 'drawer', -192, 99.6, 0);
  L('aptA_file1', 'filecab', -197.8, 92.0, 0); L('aptA_trash1', 'trash', -162, 115.6, 0.4); L('aptA_med1', 'medcab', -176, 82.2, 0);
  L('aptA_tool1', 'toolbox', -160.8, 114.0, 0); L('aptA_mil1', 'military', -197.6, 102.0, 0);
  N(-168, 86, 0); N(-178, 84.4, 0); N(-186, 94, 0.6); N(-176, 104, Math.PI); N(-166, 108, 1.2);

  EB({
    x0: -288, z0: 20, x1: -258, z1: 70, h: 22, name: '河畔公寓', sub: 'RIVERSIDE · 1F 大堂', accent: '#8fd3ff', facade: 0x6f7c86,
    doorSide: 'east', doorPos: 45, floorColor: 0x3d484e,
    props: [
      { type: 'counter', x: -283.4, z: 52, w: 1.0, d: 7, color: 0x3a4a52, top: 0xb9c8cc },
      { type: 'desk', x: -268, z: 24.4, rot: 0, color: 0x3a4a52 }, { type: 'desk', x: -264, z: 34, rot: Math.PI / 2, color: 0x3a4a52 },
      { type: 'shelf', x: -286.4, z: 28, w: 0.9, d: 5, h: 2.3, rot: 0 }, { type: 'shelf', x: -286.4, z: 38, w: 0.9, d: 5, h: 2.3, rot: 0 },
      { type: 'bed', x: -262, z: 64, rot: 0 }, { type: 'bed', x: -270, z: 64, rot: 0 },
      { type: 'plant', x: -261.5, z: 67 }, { type: 'plant', x: -261.5, z: 22.5 },
    ],
    roof: { props: [{ type: 'tank', x: -280, z: 26 }, { type: 'ac', x: -268, z: 54, w: 2, d: 1.6 }] },
  });
  L('aptB_safe1', 'safe', -286.0, 24.4, 0); L('aptB_drawer1', 'drawer', -268, 25.9, 0); L('aptB_drawer2', 'drawer', -265.4, 34, Math.PI / 2);
  L('aptB_file1', 'filecab', -286.2, 58.0, 0); L('aptB_trash1', 'trash', -261, 61, 0.4); L('aptB_med1', 'medcab', -284, 67.4, 0);
  L('aptB_tool1', 'toolbox', -261.0, 42.0, -Math.PI / 2);
  N(-268, 30, 0.4); N(-274, 46, 0); N(-266, 56, Math.PI); N(-280, 42, Math.PI / 2);

  /* ═══════════════════════════════════════════════════════════════════════
     ⑥ 四角：NE 边防哨所 / SW 西郊农场 / NW 荒原遗迹 / SE 变电站
     ═══════════════════════════════════════════════════════════════════════ */
  // NE 边防哨所
  EB({
    x0: 232, z0: -268, x1: 252, z1: -254, h: 6, name: '边防哨所', sub: 'BORDER OUTPOST · 东部军区', accent: '#3ee7c0', facade: 0x7f8a80,
    doorSide: 'south', doorPos: 242, floorColor: 0x44484a,
    props: [
      { type: 'box', x: 236, z: -264, w: 1.2, h: 1.0, d: 1.2, color: 0x4a5240 }, { type: 'box', x: 247.5, z: -264.5, w: 1.0, h: 0.9, d: 1.0, color: 0x4a5240 },
      { type: 'bed', x: 247, z: -258, rot: 0 }, { type: 'desk', x: 237, z: -258, rot: Math.PI / 2, color: 0x3a3226 },
    ],
  });
  L('out_mil1', 'military', 250.2, -258.5, -Math.PI / 2); L('out_trash1', 'trash', 234.2, -265.8, 0.3); L('out_drawer1', 'drawer', 237, -259.4, 0); L('out_med1', 'medcab', 250.4, -265.5, -Math.PI / 2);
  N(242, -251.4, 0);
  watchtower(242, -234);
  const SB = 0xb7a37e;
  box(235, 0.5, -228, 2.4, 1.0, 0.9, matS(SB, { rough: 1 })); m.addBox(233.8, 0, -228.5, 236.2, 1.0, -227.5, 'sand');
  box(249, 0.5, -228, 2.4, 1.0, 0.9, matS(SB, { rough: 1 })); m.addBox(247.8, 0, -228.5, 250.2, 1.0, -227.5, 'sand');
  box(228, 0.5, -244, 0.9, 1.0, 2.4, matS(SB, { rough: 1 })); m.addBox(227.5, 0, -245.2, 228.5, 1.0, -242.8, 'sand');
  [[260, -280, 5], [278, -250, 7], [262, -230, 4], [222, -282, 6], [212, -242, 4]].forEach(([rx, rz, s]) => rock(rx, rz, s));
  [[262, -270, 1], [270, -244, 0.8], [254, -286, 0.9], [214, -270, 1.0]].forEach(([tx2, tz2, s]) => tree(tx2, tz2, s, true));
  L('out_tool1', 'toolbox', 256, -246, 0.4);

  // SW 西郊农场
  {
    plane(-284, 215, -252, 240, 0.03, matS(0x8a7c4a, { rough: 1 })); plane(-284, 250, -252, 284, 0.03, matS(0x8a7c4a, { rough: 1 }));
    EB({
      x0: -278, z0: 244, x1: -246, z1: 276, h: 8, name: '西郊农场', sub: 'FARM · 谷仓', accent: '#ffd27a', facade: 0x6f4a32,
      doorSide: 'north', doorPos: -262, floorColor: 0x40372c,
      props: [
        { type: 'box', x: -274, z: 250, w: 2.4, h: 1.8, d: 2.4, color: 0xc9a85a }, { type: 'box', x: -274, z: 258, w: 2.4, h: 1.6, d: 2.4, color: 0xb89a50 },
        { type: 'box', x: -274, z: 268, w: 2.2, h: 2.0, d: 2.2, color: 0xc9a85a }, { type: 'box', x: -250.5, z: 272, w: 2.2, h: 1.8, d: 2.2, color: 0x9a7a4a },
        { type: 'shelf', x: -258, z: 274.4, w: 8, d: 0.9, h: 2.3, rot: 0 },
        { type: 'counter', x: -250.4, z: 256, w: 1.0, d: 6, color: 0x4a3a2a, top: 0xb99a5a },
        { type: 'desk', x: -254, z: 249.6, rot: 0, color: 0x4a3a2a },
      ],
    });
    L('farm_safe1', 'safe', -248.4, 274.0, 0); L('farm_drawer1', 'drawer', -254, 251.2, 0); L('farm_tool2', 'toolbox', -276.2, 264, -Math.PI / 2);
    L('farm_med1', 'medcab', -276.4, 271.0, 0); L('farm_file1', 'filecab', -269.2, 274.4, 0);
    N(-262, 252, Math.PI); N(-256, 262, 0.5); N(-266, 266, 1.0);
    cyl(-239, 270, 3.0, 3.0, 12, 6, matS(0xc8ccd0, { metal: 0.35, rough: 0.5 }), 18); cone(-239, 270, 3.2, 2.2, 13.1, matS(0x9a4a3a, { rough: 0.7 }), 18);
    m.addBox(-242, 0, 267, -236, 13, 273, 'metal');
    for (const [bx2, bz2] of [[-232, 226], [-227, 233], [-236, 238], [-231, 246]]) { const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.3, 14), matS(0xd9b45a, { rough: 0.95 })); hb.rotation.z = Math.PI / 2; hb.position.set(bx2, 0.95, bz2); hb.castShadow = true; g.add(hb); m.addBox(bx2 - 0.7, 0, bz2 - 0.95, bx2 + 0.7, 1.9, bz2 + 0.95, 'wood'); }
    [[-220, 220], [-228, 262], [-218, 280], [-266, 230], [-262, 286]].forEach(([tx2, tz2]) => tree(tx2, tz2, 1.0));
    L('farm_mat1', 'matpile', -241, 258, 0); L('farm_mat2', 'matpile', -234, 252, Math.PI / 2); L('farm_tool1', 'toolbox', -270, 240, 0.4); L('farm_trash1', 'trash', -252, 286, 0.3); L('farm_mil1', 'military', -244, 284, -0.3);
    N(-244, 262, 0.6); N(-260, 240, 1.2);
    const sg = m._signPlane('西郊农场', '#ffd27a', 6, 1.2, 'WEST FARM · 半径 3.6km'); sg.position.set(-262, 9.2, 242.2); g.add(sg);
  }

  // NW 荒原遗迹
  {
    [[-250, -240, 6], [-236, -252, 4], [-270, -256, 8], [-215, -225, 5], [-290, -222, 7], [-228, -202, 3.5], [-256, -210, 4], [-205, -262, 6], [-280, -280, 9]].forEach(([rx, rz, s]) => rock(rx, rz, s));
    EB({ x0: -246, z0: -238, x1: -234, z1: -228, h: 3.4, name: '荒原遗迹 A', sub: 'RUIN · 可拆', accent: '#c9b48e', facade: 0x6a6156, doorSide: 'east', doorPos: -233, floorColor: 0x39332a, props: [{ type: 'box', x: -242.4, z: -235.4, w: 1.4, h: 1.0, d: 1.4, color: 0x7a6a52 }] });
    EB({ x0: -256, z0: -232, x1: -250, z1: -212, h: 3.2, name: '荒原遗迹 B', sub: 'RUIN · 可拆', accent: '#c9b48e', facade: 0x665d52, doorSide: 'east', doorPos: -222, floorColor: 0x39332a, props: [] });
    EB({ x0: -226, z0: -244, x1: -216, z1: -232, h: 3.2, name: '荒原遗迹 C', sub: 'RUIN · 可拆', accent: '#c9b48e', facade: 0x665d52, doorSide: 'west', doorPos: -238, floorColor: 0x39332a, props: [{ type: 'box', x: -219.4, z: -234.4, w: 1.2, h: 1.0, d: 1.2, color: 0x6f665a }] });
    L('ruin_safe1', 'safe', -245.0, -236.8, 0); L('ruin_drawer1', 'drawer', -253.4, -226, Math.PI / 2); L('ruin_tool2', 'toolbox', -222.4, -234.6, 0.4);
    N(-240, -231.6, 2.4); N(-225.6, -240, 0.6);
    [[-222, -258, 0.9], [-262, -246, 1.1], [-240, -266, 0.8], [-276, -230, 1.0], [-232, -214, 0.85]].forEach(([tx2, tz2, s]) => tree(tx2, tz2, s, true));
    L('ruin_mat1', 'matpile', -240, -246, 0); L('ruin_tool1', 'toolbox', -242, -223, 0.5); L('ruin_mil1', 'military', -262, -220, 0.2); L('ruin_trash1', 'trash', -230, -241, -0.3);
  }

  // SE 220kV 变电站
  {
    EB({
      x0: 198, z0: 208, x1: 222, z1: 222, h: 5, name: '220kV 变电站', sub: 'SUBSTATION · 控制室', accent: '#ffe066', facade: 0x8f8f86,
      doorSide: 'south', doorPos: 203, floorColor: 0x3a3a36,
      props: [
        { type: 'counter', x: 212, z: 209.7, w: 12, d: 0.9, color: 0x3a3d3c, top: 0xc9b25a },
        { type: 'shelf', x: 220.4, z: 215, w: 0.9, d: 4, h: 2.3, rot: 0 },
        { type: 'box', x: 200.8, z: 219.4, w: 1.5, h: 1.4, d: 1.5, color: 0x6a7078 }, { type: 'box', x: 200.8, z: 213.6, w: 1.4, h: 1.2, d: 1.4, color: 0x7e868e },
        { type: 'desk', x: 210, z: 212.8, rot: 0, color: 0x353c40 },
      ],
    });
    L('sub_safe1', 'safe', 220.6, 209.8, 0); L('sub_drawer1', 'drawer', 210, 214.2, 0); L('sub_med1', 'medcab', 198.8, 210.4, 0);
    L('sub_file1', 'filecab', 198.8, 217.4, 0);
    N(206.6, 211.6, 0); N(214.4, 215.4, 0.4); N(203.6, 214.6, Math.PI);
    transformer(238, 214); transformer(250, 214); transformer(238, 236); transformer(250, 236);
    for (let i = 0; i < 7; i++) { box(200 + i * 10, 1.2, 204, 0.22, 2.4, 0.22, matS(0x6a7480, { metal: 0.6 })); box(200 + i * 10, 1.2, 262, 0.22, 2.4, 0.22, matS(0x6a7480, { metal: 0.6 })); }
    box(230, 2.2, 204, 62, 0.14, 0.14, matS(0x6a7480, { metal: 0.6 })); box(230, 2.2, 262, 62, 0.14, 0.14, matS(0x6a7480, { metal: 0.6 }));
    [[268, 230, 22, 34]].forEach(() => { cyl(268, 234, 0.35, 0.5, 22, 11, matS(0x7e868e, { metal: 0.5, rough: 0.5 }), 10); box(266, 20, 228, 4.6, 0.3, 0.3, matS(0x7e868e, { metal: 0.5 })); box(266, 20, 234, 4.6, 0.3, 0.3, matS(0x7e868e, { metal: 0.5 })); m.addBox(267.4, 0, 233.4, 268.6, 22, 234.6, 'metal'); });
    L('sub_tool1', 'toolbox', 232, 250, 0.3); L('sub_trash1', 'trash', 258, 256, 0.3); L('sub_mat1', 'matpile', 212, 250, 0);
    N(226, 246, 0.4); N(240, 246, -0.5);
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ⑦ 高速路灯 + 荒野点缀（不挡路）
     ═══════════════════════════════════════════════════════════════════════ */
  for (let d = -290; d <= -120; d += 42) { lamp(9.4, d, 0); lamp(-9.4, d + 21, Math.PI); }
  for (let d = 120; d <= 290; d += 42) { lamp(9.4, d, 0); lamp(-9.4, d + 21, Math.PI); }
  for (let d = -290; d <= -120; d += 42) { lamp(d, -9.4, Math.PI / 2); lamp(d + 21, 9.4, -Math.PI / 2); }
  for (let d = 120; d <= 290; d += 42) { lamp(d, -9.4, Math.PI / 2); lamp(d + 21, 9.4, -Math.PI / 2); }
  for (let d = -90; d <= 90; d += 36) { lamp(d, -111.6, Math.PI / 2); lamp(d, 111.6, -Math.PI / 2); lamp(-111.6, d, 0); lamp(111.6, d, Math.PI); }

  {
    const occupied = (x, z) => {
      if (Math.abs(x) < 116 && Math.abs(z) < 116) return true;                       // 内城 + 环路以内
      if (Math.abs(Math.abs(x) - 104) < 12 || Math.abs(Math.abs(z) - 104) < 12) return true;   // 环路
      if (Math.abs(x) < 11 || Math.abs(z) < 11) return true;                         // 十字高速
      if (Math.abs(Math.abs(x) - 300) < 11 || Math.abs(Math.abs(z) - 300) < 11) return true;   // 外环
      if (z < -118 && z > -290 && Math.abs(x) < 150) return true;                    // 北区
      if (z > 118 && z < 292 && Math.abs(x) < 150) return true;                      // 南区
      if (x > 118 && x < 292 && Math.abs(z) < 150) return true;                      // 东区
      if (x < -118 && x > -292 && Math.abs(z) < 150) return true;                    // 西区
      if (x > 195 && x < 292 && z > -292 && z < -200) return true;
      if (x > -292 && x < -200 && z > 202 && z < 292) return true;
      return false;
    };
    let placed = 0;
    for (let i = 0; i < 260 && placed < 64; i++) {
      const x = (rnd() * 2 - 1) * 300, z = (rnd() * 2 - 1) * 300;   // v2.7：旧外城点缀收进 ±300（新城带由 expansion.js 负责）
      if (occupied(x, z)) continue;
      const r = rnd();
      if (r < 0.45) rock(x, z, 2 + rnd() * 4); else tree(x, z, 0.9 + rnd() * 0.6, r > 0.78);
      placed++;
    }
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ⑧ 外城载具（可驾驶 + 静态）
     ═══════════════════════════════════════════════════════════════════════ */
  m.vehicleSpawns.push(
    // 北 · 航天基地停车场
    { id: 'nv_suv', kind: 'suv', x: 24, z: -130, yaw: 0 }, { id: 'nv_pickup', kind: 'pickup', x: 36, z: -130, yaw: 0 }, { id: 'nv_van', kind: 'van', x: 52, z: -146, yaw: Math.PI / 2 },
    // 东 · 军区
    { id: 'ev_suv', kind: 'suv', x: 129, z: -72, yaw: Math.PI / 2 }, { id: 'ev_pickup', kind: 'pickup', x: 129, z: 68, yaw: -Math.PI / 2 }, { id: 'ev_van', kind: 'van', x: 129, z: 32, yaw: -Math.PI / 2 },
    // 南 · 港区
    { id: 'sv_pickup', kind: 'pickup', x: -32, z: 134, yaw: Math.PI / 2 }, { id: 'sv_van', kind: 'van', x: -42, z: 148, yaw: Math.PI / 2 }, { id: 'sv_suv', kind: 'suv', x: -22, z: 148, yaw: 0 },
    { id: 'sv_pickup2', kind: 'pickup', x: 108, z: 160, yaw: 0.35 },
    // 西 · 山脊新城
    { id: 'wv_suv', kind: 'suv', x: -127, z: 30, yaw: Math.PI / 2 }, { id: 'wv_pickup', kind: 'pickup', x: -127, z: -100, yaw: Math.PI / 2 }, { id: 'wv_taxi', kind: 'taxi', x: -127, z: 70, yaw: Math.PI / 2 },
  );
  m.staticCars.push(
    { kind: 'suv', x: 44, z: -130, yaw: 0, color: 0x4a5a6a }, { kind: 'van', x: 56, z: -130, yaw: Math.PI, color: 0xd8dbe2 },
    { kind: 'pickup', x: 184, z: -61, yaw: Math.PI / 2, color: 0x5a6250 }, { kind: 'suv', x: 184, z: 60, yaw: -Math.PI / 2, color: 0x4a5240 },
    { kind: 'van', x: 129, z: -100, yaw: Math.PI / 2, color: 0xd8dbe2 },
    { kind: 'pickup', x: -30, z: 158, yaw: 0, color: 0x8a7a4a }, { kind: 'van', x: -30, z: 166, yaw: 0, color: 0x3e6fa0 },
    { kind: 'taxi', x: -127, z: -70, yaw: -Math.PI / 2, color: 0xf2c94c }, { kind: 'suv', x: -127, z: 100, yaw: -Math.PI / 2, color: 0x6a3fb5 },
    { kind: 'pickup', x: 200, z: 96, yaw: 0.2, color: 0x6b6f75 },
  );

  /* ═══════════════════════════════════════════════════════════════════════
     ⑨ 路网 roadNet（前 25 个节点 = 内城 5×5，与 police.js 原 nodeId 完全一致）
     ═══════════════════════════════════════════════════════════════════════ */
  {
    const nodes = [], idx = new Map(), adj = [];
    const key = (x, z) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
    const add = (x, z) => { const k = key(x, z); if (idx.has(k)) return idx.get(k); const i = nodes.length; nodes.push({ x, z }); adj.push([]); idx.set(k, i); return i; };
    const link = (a, b) => { if (a === b || adj[a].includes(b)) return; adj[a].push(b); adj[b].push(a); };
    const at = (x, z) => add(x, z);

    // ① 内城 5×5（i*5+j）
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) add(ROADS[i], ROADS[j]);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      if (i < 4) link(i * 5 + j, (i + 1) * 5 + j);
      if (j < 4) link(i * 5 + j, i * 5 + j + 1);
    }
    // ② 环路（±104）：与内城道路延长线的交点 + 四角
    for (const t of ROADS) { at(104, t); at(-104, t); at(t, 104); at(t, -104); }
    at(-104, -104); at(104, -104); at(104, 104); at(-104, 104);
    const ringSide = (pts) => { for (let k = 0; k + 1 < pts.length; k++) link(at(pts[k][0], pts[k][1]), at(pts[k + 1][0], pts[k + 1][1])); };
    const XS = [-104, ...ROADS, 104], ZS = [-104, ...ROADS, 104];
    ringSide(XS.map(x => [x, -104])); ringSide(XS.map(x => [x, 104]));
    ringSide(ZS.map(z => [-104, z])); ringSide(ZS.map(z => [104, z]));
    // ③ 内城 → 环路 连接
    for (const t of ROADS) {
      link(at(t, -60), at(t, -104)); link(at(t, 60), at(t, 104));
      link(at(-60, t), at(-104, t)); link(at(60, t), at(104, t));
    }
    // ④ 外环高速（±300）+ 十字高速中点 + 放射连接
    for (const [x, z] of [[-300, -300], [0, -300], [300, -300], [300, 0], [300, 300], [0, 300], [-300, 300], [-300, 0]]) at(x, z);
    at(0, -200); at(0, 200); at(-200, 0); at(200, 0);
    ringSide([[-300, -300], [0, -300], [300, -300]]); ringSide([[300, -300], [300, 0], [300, 300]]);
    ringSide([[300, 300], [0, 300], [-300, 300]]); ringSide([[-300, 300], [-300, 0], [-300, -300]]);
    ringSide([[0, -104], [0, -200], [0, -300]]); ringSide([[0, 104], [0, 200], [0, 300]]);
    ringSide([[-104, 0], [-200, 0], [-300, 0]]); ringSide([[104, 0], [200, 0], [300, 0]]);

    m.roadNet = { nodes, adj };
  }

  /* ═══════════════════════════════════════════════════════════════════════
     v2.7 第 ⑩ 阶段：外环新城区（expansion.js）—— 三环高速 ±420 + 临空经济区 / 东岸金融新城 /
       南湾滨海度假区 / 奥体新城 + 四角（风电场 / 渔人码头 / 生态湿地 / 旧采石场）
       必须在 roadNet 建好之后、区域归属之前调用
     ═══════════════════════════════════════════════════════════════════════ */
  buildExpansion(m, {
    g, T, rnd, V3, matS, box, cyl, cone, ball, plane, pad, road, block, EB, L, N,
    tree, rock, bench, lamp, crate, tank, radarDish, watchtower, heli, fireTruck, crane, transformer, containerYard, ROAD_C: null, ROADS,
  });

  /* ═════════════════════════════════════════════════════════════════
     v2.8 第 ⑪ 阶段：十字高架快速路（elevated.js） + 功能性建筑群（services.js · 32 栋）
       必须在 buildExpansion 之后、区域归属（regionOf 打标 / 空地 / 行人路线合并）之前调用
     ═════════════════════════════════════════════════════════════════ */
  buildElevated(m, { g, T, rnd, matS, box, cyl, pad, road, lamp, EB, L, N });
  buildServices(m, { g, T, rnd, matS, box, cyl, pad, road, lamp, EB, L, N });
  buildSkyline36(m, { g, T, rnd, matS, box, cyl, pad, road, lamp, EB, L, N });   // v3.6：天际线升级

  /* ═══════════════════════════════════════════════════════════════════════
     v2.2 第 3 阶段：区域归属 · 错落空地 · 外城行人/更多 NPC · 直升机停机位 · 粗粝杂物污渍
     ═══════════════════════════════════════════════════════════════════════ */

  // ① 区域归属（象限划分）：给所有还没标 region 的搜刮点 / NPC 点位打标签（内城 = inner）
  const regionOf = (x, z) => {
    // v2.7：新城区优先（±306..432 环带：四角 → 北临空 / 南南湾 / 东岸 CBD / 西奥体）
    { const ax = Math.abs(x), az = Math.abs(z);
      if (ax <= 432 && az <= 432 && (ax > 306 || az > 306)) {
        if (x > 306 && z < -306) return 'wind';
        if (x > 306 && z > 306) return 'marina';
        if (x < -306 && z > 306) return 'wetland';
        if (x < -306 && z < -306) return 'quarry';
        if (z < -306) return 'airport';
        if (z > 306) return 'bay';
        if (x > 306) return 'cbd';
        return 'sport';
      } }
    if (Math.abs(x) < 82 && Math.abs(z) < 82) return 'inner';
    if (z < -118 && x > -160 && x < 150) return 'space';
    if ((x > 118 && z > -150 && z < 150) || (x > 180 && z < -200)) return 'mil';
    if (z > 118 && x > -150 && x < 150) return 'port';
    if (x < -118 && z > -150 && z < 150) return 'town';
    if (x < -190 && z > 190) return 'farm';
    if (x > 190 && z > 190) return 'power';
    return 'ruin';
  };
  for (const sp of m.lootSpots) if (!sp.region) sp.region = regionOf(sp.x, sp.z);
  for (const sp of m.npcSpots) if (!sp.region) sp.region = regionOf(sp.x, sp.z);

  // ② 外城错落空地（6 块 · 各区 1 块：航天基地 / 军区 / 港区 / 新城 / 东北哨所 / 变电站）
  //    四角水泥柱立在空地外沿 → 空地内部完全空着，可按 V 任意搭建掩体
  const LOTS = [
    { x0: -58, z0: -206, x1: -28, z1: -172, name: '航天基地北空地', region: 'space' },
    { x0: 206, z0: 70, x1: 240, z1: 100, name: '军区东空地', region: 'mil' },
    { x0: -44, z0: 240, x1: -10, z1: 272, name: '港区西空地', region: 'port' },
    { x0: -196, z0: 128, x1: -162, z1: 160, name: '新城南空地', region: 'town' },
    { x0: 196, z0: -272, x1: 226, z1: -246, name: '东北哨所空地', region: 'ruin' },
    { x0: 176, z0: 232, x1: 206, z1: 262, name: '变电站西空地', region: 'power' },
  ];
  {
    const postM = matS(0x9b968c, { rough: 0.95 }), capM = matS(0xe0a422, { rough: 0.6 }), tapeM = matS(0xe8b52e, { rough: 0.7 }), woodM = matS(0x8a6c44, { rough: 0.9 });
    for (const L0 of LOTS) {
      const { x0, z0, x1, z1, name, region } = L0;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      pad(x0, z0, x1, z1, 0x8a7f6b, { y: 0.016 });
      // 四角水泥柱 + 黄帽（在空地外沿 ±0.24 → 不占空地内部）
      for (const [px, pz] of [[x0 - 0.24, z0 - 0.24], [x1 + 0.24, z0 - 0.24], [x0 - 0.24, z1 + 0.24], [x1 + 0.24, z1 + 0.24]]) {
        box(px, 1.05, pz, 0.34, 2.1, 0.34, postM);
        box(px, 2.17, pz, 0.46, 0.16, 0.46, capM);
      }
      // 黄黑警示带（细条装饰，无碰撞）
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        box(cx + sgn * w * 0.27, 0.55, z0 - 0.02, w * 0.4, 0.06, 0.05, tapeM);
        box(cx + sgn * w * 0.27, 0.55, z1 + 0.02, w * 0.4, 0.06, 0.05, tapeM);
        box(x0 - 0.02, 0.55, cz + sgn * d * 0.27, 0.05, 0.06, d * 0.4, tapeM);
        box(x1 + 0.02, 0.55, cz + sgn * d * 0.27, 0.05, 0.06, d * 0.4, tapeM);
      }
      // 南北两面招牌
      for (const [zz, ry] of [[z0 - 0.2, Math.PI], [z1 + 0.2, 0]]) {
        const sg = m._signPlane(name, '#ffd27a', Math.min(w * 0.72, 7), 0.9, '空地 · 按 V 搭建掩体', true);
        sg.position.set(cx, 1.95, zz); sg.rotation.y = ry; g.add(sg);
        for (const dx of [-1.7, 1.7]) box(cx + dx, 1.2, zz, 0.08, 2.4, 0.08, matS(0x55595f, { metal: 0.4 }));
      }
      // 角落散落建材（无碰撞装饰）
      box(x0 + 1.0, 0.24, z0 + 0.9, 0.9, 0.18, 0.5, woodM, 0.3); box(x0 + 1.0, 0.42, z0 + 0.9, 0.8, 0.16, 0.45, woodM, -0.2);
      // 空地补给：材料堆（搜刮）+ 1 名现场 NPC（身份按区域）
      m.lootSpots.push({ id: `lot_${region}_mat`, kind: 'matpile', x: x1 - 1.5, z: z1 - 1.3, y: 0.15, yaw: 0.4, region });
      m.npcSpots.push({ x: x0 + 1.3, z: z1 - 1.1, yaw: 0.8, kind: 'stand', role: '', region });
      m.radarRects.push({ x0, z0, x1, z1, type: 'lot', accent: 'rgba(255,210,120,0.62)' });
      m.lots.push({ x0, x1, z0, z1, name, region });
    }
  }

  // ③ 外城街头行人路线（人行道 / 路肩；walkPaths 由 npc.js 生成行人，并在每个路线中点放 1 名站立 NPC）
  {
    const A = 10.5, R = 290;
    m.walkPaths = [
      ...(m._expWalkPaths || []),   // v2.7：新城区（三环内外四区 + 四角）行人路线
      // 北环
      { pts: [[12, -R], [140, -R], [270, -R]], region: 'space' },
      { pts: [[-270, -R], [-140, -R], [-12, -R]], region: 'ruin' },
      // 南环
      { pts: [[-140, R], [-60, R], [-12, R]], region: 'port' },
      { pts: [[-270, R], [-235, R], [-195, R]], region: 'farm' },
      { pts: [[150, R], [185, R], [245, R]], region: 'power' },
      // 西环
      { pts: [[-R, -140], [-R, -80], [-R, -12]], region: 'town' },
      { pts: [[-R, -270], [-R, -225], [-R, -170]], region: 'ruin' },
      { pts: [[-R, 12], [-R, 80], [-R, 140]], region: 'town' },
      { pts: [[-R, 170], [-R, 225], [-R, 270]], region: 'farm' },
      // 东环
      { pts: [[R, -270], [R, -225], [R, -180]], region: 'mil' },
      { pts: [[R, -140], [R, -80], [R, -12]], region: 'mil' },
      { pts: [[R, 12], [R, 80], [R, 140]], region: 'mil' },
      { pts: [[R, 170], [R, 225], [R, 270]], region: 'power' },
      // 十字大道两侧人行道
      { pts: [[-A, -120], [-A, -200], [-A, -282]], region: 'space' },
      { pts: [[A, -120], [A, -200], [A, -282]], region: 'space' },
      { pts: [[-A, 120], [-A, 200], [-A, 282]], region: 'port' },
      { pts: [[A, 120], [A, 200], [A, 282]], region: 'port' },
      { pts: [[-120, A], [-200, A], [-282, A]], region: 'town' },
      { pts: [[-120, -A], [-200, -A], [-282, -A]], region: 'town' },
      { pts: [[120, A], [200, A], [282, A]], region: 'mil' },
      { pts: [[120, -A], [200, -A], [282, -A]], region: 'mil' },
    ];
    // 每条路线中点放 1 名站立 NPC（并肩/对面站位，离路线 0.9m）
    for (const wp of m.walkPaths) {
      const a = wp.pts[0], b = wp.pts[1];
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l, nz = dx / l;             // 垂直方向（朝路内一侧）
      m.npcSpots.push({ x: mx + nx * 0.9, z: mz + nz * 0.9, yaw: Math.atan2(-nx, -nz), kind: 'stand', role: '', region: wp.region });
    }
  }

  // ④ 直升机停机位（停机坪两架静态机之间，13m 净空）：可驾驶 · 联机 veh 同步
  m.vehicleSpawns.push({ id: 'heli1', kind: 'heli', x: 155.5, z: -33, yaw: 0 });

  // ⑤ 粗粝质感：油污 / 水渍 / 碎砖瓦砾 / 枯草丛（纯装饰无碰撞，全部避开内城与道路中心）
  {
    const stainMat = new THREE.MeshBasicMaterial({ color: 0x1c1a16, transparent: true, opacity: 0.34, depthWrite: false });
    const stainMat2 = new THREE.MeshBasicMaterial({ color: 0x2a2620, transparent: true, opacity: 0.28, depthWrite: false });
    const stainGeo = new THREE.CircleGeometry(1, 14);
    let nStain = 0, guard = 0;
    while (nStain < 120 && guard++ < 1400) {
      const x = (rnd() - 0.5) * 600, z = (rnd() - 0.5) * 600;   // v2.7：±300（新城污渍由 expansion.js 撒）
      if (Math.abs(x) < 112 && Math.abs(z) < 112) continue;                 // 内城不撒
      if (!m.inIsland || !m.inIsland(x, z, 6)) continue;
      let hit0 = false; for (const c of m.colliders) { if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ && c.maxY > 0.05) { hit0 = true; break; } }
      if (hit0) continue;
      const r = 0.8 + rnd() * 2.2;
      const q = new THREE.Mesh(stainGeo, rnd() < 0.5 ? stainMat : stainMat2);
      q.rotation.x = -Math.PI / 2; q.scale.set(r, r * (0.6 + rnd() * 0.5), 1); q.position.set(x, 0.018 + nStain * 0.00002, z);
      g.add(q); nStain++;
    }
    const rubA = matS(0x77726a, { rough: 1 }), rubB = matS(0x5f5a52, { rough: 1 }), weed = matS(0x4c5a34, { rough: 1 });
    let nRub = 0; guard = 0;
    while (nRub < 90 && guard++ < 1600) {
      const x = (rnd() - 0.5) * 600, z = (rnd() - 0.5) * 600;   // v2.7：±300
      if (!m.inIsland || !m.inIsland(x, z, 10)) continue;
      {   // 落点已在碰撞体里（楼 / 墙 / 货柜 / 车）→ 重摇
        let hit = false; for (const c of m.colliders) { if (x > c.minX - 0.8 && x < c.maxX + 0.8 && z > c.minZ - 0.8 && z < c.maxZ + 0.8 && c.maxY > 0.05) { hit = true; break; } }
        if (hit) continue;
      }
      if (rnd() < 0.55) {          // 碎砖瓦砾堆
        const k = 2 + (rnd() * 4 | 0);
        for (let i = 0; i < k; i++) box(x + (rnd() - 0.5) * 1.3, 0.06 + rnd() * 0.1, z + (rnd() - 0.5) * 1.3, 0.2 + rnd() * 0.3, 0.12 + rnd() * 0.16, 0.2 + rnd() * 0.28, rnd() < 0.5 ? rubA : rubB, rnd() * 3.14);
      } else {                     // 枯草丛
        for (let i = 0; i < 3; i++) cone(x + (rnd() - 0.5) * 0.5, z + (rnd() - 0.5) * 0.5, 0.16 + rnd() * 0.1, 0.35 + rnd() * 0.3, 0.18, weed, 5);
      }
      nRub++;
    }
    m.outerStats = m.outerStats || {};
  }

  // 记录外城统计（调试 / 测试用）
  m.outerStats = {
    lootSpots: m.lootSpots.length, npcSpots: m.npcSpots.length,
    vehicleSpawns: m.vehicleSpawns.length, staticCars: m.staticCars.length,
    roadNodes: m.roadNet.nodes.length, buildings: m.buildings.length,
    lots: m.lots.length, walkPaths: m.walkPaths.length,
    expansion: m.expansionStats || null,
  };
}