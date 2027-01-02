// v4.47 垂直交通 2.0：全自动电梯系统（地面 6 个地铁/地下街入口 ⇄ B1；B1 ⇄ B2 中央站；B2 ⇄ B3 研究所；B1 东地下街 ⇄ B3 泵房；B3 泵房 ⇄ B4 遗迹）
// 结构：玻璃井道 + 金属框架 + 每层滑动门（InstancedMesh 合批，1 个 draw call）+ 每台轿厢（金属/玻璃/灯带 3 个合批 mesh）+ 每层楼层显示器（Canvas 动态刷新）+ 按钮面板
// 交互：站在门前按 F → 呼梯 → 开门 → 进轿厢 → 关门 → 升降 → 开门 → 出梯（全程锁定镜头在轿厢内，含起停缓动 / 楼层提示音 / 电机低频）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const CYAN = '#3ee6ff', AMBER = '#ffb648', PURPLE = '#b86bff', GREEN = '#5dff8a', ORANGE = '#ff7a45';

/* 电梯定义：x0..x1 / z0..z1 为井道内净尺寸；door: n=+z 面 · s=-z 面 · e=+x 面 · w=-x 面 */
export const ELEV_DEFS = [
  // ── 6 座地面入口（玻璃无障碍电梯，B1 出口通入入口候梯厅 / 地下商业街走廊）──
  { id: 'ks_nw', name: '中央站 1号口 · 无障碍电梯', sub: 'METRO EXIT 1 · ELEVATOR', accent: CYAN, x0: -20.1, x1: -18.2, z0: 14.6, z1: 17.0, topY: 2.95, kiosk: true,
    levels: [ { y: 0, tag: '1F', label: '地面 · 1号口', door: 'n', exit: [-19.15, 17.95], yaw: Math.PI }, { y: -4, tag: 'B1', label: 'B1 · 地下商业街', door: 's', exit: [-19.15, 13.65], yaw: 0 } ] },
  { id: 'ks_ne', name: '中央站 2号口 · 无障碍电梯', sub: 'METRO EXIT 2 · ELEVATOR', accent: CYAN, x0: 19.9, x1: 21.8, z0: 14.6, z1: 17.0, topY: 2.95, kiosk: true,
    levels: [ { y: 0, tag: '1F', label: '地面 · 2号口', door: 'n', exit: [20.85, 17.95], yaw: Math.PI }, { y: -4, tag: 'B1', label: 'B1 · 地下商业街', door: 's', exit: [20.85, 13.65], yaw: 0 } ] },
  { id: 'ks_sw', name: '中央站 3号口 · 无障碍电梯', sub: 'METRO EXIT 3 · ELEVATOR', accent: CYAN, x0: -20.1, x1: -18.2, z0: -19.0, z1: -16.6, topY: 2.95, kiosk: true,
    levels: [ { y: 0, tag: '1F', label: '地面 · 3号口', door: 's', exit: [-19.15, -19.95], yaw: 0 }, { y: -4, tag: 'B1', label: 'B1 · 地下商业街', door: 'n', exit: [-19.15, -15.65], yaw: Math.PI } ] },
  { id: 'ks_se', name: '中央站 4号口 · 无障碍电梯', sub: 'METRO EXIT 4 · ELEVATOR', accent: CYAN, x0: 21.9, x1: 23.8, z0: -19.0, z1: -16.6, topY: 2.95, kiosk: true,
    levels: [ { y: 0, tag: '1F', label: '地面 · 4号口', door: 's', exit: [22.85, -19.95], yaw: 0 }, { y: -4, tag: 'B1', label: 'B1 · 地下商业街', door: 'n', exit: [22.85, -15.65], yaw: Math.PI } ] },
  { id: 'ks_me', name: '东地下街 · 无障碍电梯', sub: 'UNDERGROUND MARKET · ELEVATOR', accent: AMBER, x0: 63.8, x1: 65.7, z0: 17.6, z1: 19.9, topY: 2.95, kiosk: true,
    levels: [ { y: 0, tag: '1F', label: '地面 · 东地下街口', door: 'n', exit: [64.75, 20.85], yaw: Math.PI }, { y: -4, tag: 'B1', label: 'B1 · 东地下街', door: 's', exit: [64.75, 16.65], yaw: 0 } ] },
  { id: 'ks_mw', name: '西地下街 · 无障碍电梯', sub: 'UNDERGROUND ARENA · ELEVATOR', accent: PURPLE, x0: -68.1, x1: -66.2, z0: -19.9, z1: -17.6, topY: 2.95, kiosk: true,
    levels: [ { y: 0, tag: '1F', label: '地面 · 西地下街口', door: 's', exit: [-67.15, -20.85], yaw: 0 }, { y: -4, tag: 'B1', label: 'B1 · 西地下街', door: 'n', exit: [-67.15, -16.65], yaw: Math.PI } ] },

  // ── 地下楼层之间（楼梯 + 电梯并行）──
  { id: 'lift_b1b2', name: '中央站站厅 · 换乘电梯', sub: 'B1 PLAZA ⇄ B2 CONCOURSE', accent: CYAN, x0: 9.9, x1: 12.15, z0: -7.55, z1: -5.3, topY: -1.15,
    levels: [ { y: -4, tag: 'B1', label: 'B1 · 地下商业街', door: 'n', exit: [11.025, -4.35], yaw: Math.PI }, { y: -10, tag: 'B2', label: 'B2 · 中央站站厅', door: 'w', exit: [8.95, -6.425], yaw: Math.PI / 2 } ] },
  { id: 'lift_b2b3', name: '黑箱研究所 · 实验电梯', sub: 'B2 CONCOURSE ⇄ B3 BLACKBOX LAB', accent: GREEN, x0: -12.5, x1: -10.1, z0: -15.2, z1: -12.8, topY: -7.15,
    levels: [ { y: -10, tag: 'B2', label: 'B2 · 中央站站厅', door: 'n', exit: [-11.3, -11.85], yaw: Math.PI }, { y: -16, tag: 'B3', label: 'B3 · 黑箱研究所', door: 'e', exit: [-9.15, -14.0], yaw: -Math.PI / 2 } ] },
  { id: 'lift_b1b3', name: '东地下街 · 深井电梯', sub: 'B1 MARKET ⇄ B3 PUMP ROOM', accent: AMBER, x0: 61.85, x1: 63.75, z0: 13.5, z1: 15.4, topY: -1.15,
    levels: [ { y: -4, tag: 'B1', label: 'B1 · 东地下街', door: 'n', exit: [62.8, 16.35], yaw: Math.PI }, { y: -16, tag: 'B3', label: 'B3 · 泵房', door: 's', exit: [62.8, 12.55], yaw: 0 } ] },
  { id: 'lift_b3b4', name: '远古遗迹 · 升降机', sub: 'B3 PUMP ROOM ⇄ B4 ANCIENT RELIC', accent: ORANGE, x0: 76.2, x1: 78.8, z0: 10.2, z1: 12.8, topY: -13.35,
    levels: [ { y: -16, tag: 'B3', label: 'B3 · 泵房通道', door: 'w', exit: [75.25, 11.5], yaw: Math.PI / 2 }, { y: -22, tag: 'B4', label: 'B4 · 远古遗迹', door: 'n', exit: [77.5, 13.75], yaw: Math.PI } ] },
];

const DOOR_W = 1.44, DOOR_H = 2.18;

function bx(list, x0, y0, z0, x1, y1, z1) {
  const g = new THREE.BoxGeometry(Math.max(0.001, x1 - x0), Math.max(0.001, y1 - y0), Math.max(0.001, z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  list.push(g);
}
function subInt(gaps, a, b) {
  const g = gaps.map(([x, y]) => [Math.max(a, Math.min(x, y)), Math.min(b, Math.max(x, y))]).filter(([x, y]) => y > x + 1e-4).sort((p, q) => p[0] - q[0]);
  const out = []; let cur = a;
  for (const [x, y] of g) { if (x > cur + 1e-4) out.push([cur, x]); cur = Math.max(cur, y); }
  if (cur < b - 1e-4) out.push([cur, b]);
  return out;
}
function sideCenter(e, side) {
  const cx = (e.x0 + e.x1) / 2, cz = (e.z0 + e.z1) / 2;
  if (side === 'n') return { x: cx, z: e.z1, ax: 'x', out: [0, 1], along: cx };
  if (side === 's') return { x: cx, z: e.z0, ax: 'x', out: [0, -1], along: cx };
  if (side === 'e') return { x: e.x1, z: cz, ax: 'z', out: [1, 0], along: cz };
  return { x: e.x0, z: cz, ax: 'z', out: [-1, 0], along: cz };
}

/* 在 buildUnderground 内调用：建全部井道 / 门 / 轿厢 / 显示器，写碰撞盒到 map.colliders（会被统一打 ug 标记） */
export function buildElevators(m, g) {
  const defs = m.elevatorDefs || ELEV_DEFS;
  const buckets = new Map();
  const B = (k) => { let a = buckets.get(k); if (!a) buckets.set(k, a = []); return a; };
  const glowKey = (hex) => 'glow:' + hex.replace('#', '');
  const dummy = new THREE.Object3D();

  const elevs = [];
  const doorRecs = [];
  for (const d of defs) {
    const e = { ...d, levels: d.levels.map(l => ({ ...l })), state: 'idle', at: 0, cabinY: d.levels[0].y, ride: null, doorOpen: 0, doorLevel: -1 };
    const cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2;
    const yBase = Math.min(...d.levels.map(l => l.y)) - 0.05, yTop = d.topY;
    const A = (k, x0, y0, z0, x1, y1, z1) => bx(B(k), x0, y0, z0, x1, y1, z1);
    const gk = glowKey(d.accent);

    // ① 井道四壁（玻璃）+ 按层门洞切分
    for (const side of ['n', 's', 'e', 'w']) {
      const wallT = 0.1;
      const ops = [];
      d.levels.forEach(l => { if (l.door === side) ops.push({ c: (side === 'n' || side === 's') ? cx : cz, y: l.y }); });
      const alongA = (side === 'n' || side === 's') ? d.x0 : d.z0;
      const alongB = (side === 'n' || side === 's') ? d.x1 : d.z1;
      const ys = [yBase, yTop]; ops.forEach(o => { ys.push(o.y, o.y + DOOR_H); });
      const ySorted = [...new Set(ys)].sort((a, b) => a - b);
      const putWall = (a, b, ya, yb) => {
        if (side === 'n') A('glass', a, ya, d.z1, b, yb, d.z1 + wallT);
        else if (side === 's') A('glass', a, ya, d.z0 - wallT, b, yb, d.z0);
        else if (side === 'e') A('glass', d.x1, ya, a, d.x1 + wallT, yb, b);
        else A('glass', d.x0 - wallT, ya, a, d.x0, yb, b);
      };
      for (let i = 0; i < ySorted.length - 1; i++) {
        const ya = ySorted[i], yb = ySorted[i + 1]; if (yb - ya < 1e-3) continue;
        const mid = (ya + yb) / 2;
        const act = ops.filter(o => mid > o.y - 1e-4 && mid < o.y + DOOR_H - 1e-4).map(o => [o.c - DOOR_W / 2, o.c + DOOR_W / 2]);
        for (const [a, b] of subInt(act, alongA, alongB)) putWall(a, b, ya, yb);
      }
    }
    // ② 金属框架：四角立柱 + 各层腰线 / 门楣 + 顶部机箱盖
    for (const [qx, qz] of [[d.x0, d.z0], [d.x1, d.z0], [d.x0, d.z1], [d.x1, d.z1]]) A('metal', qx - 0.075, yBase, qz - 0.075, qx + 0.075, yTop + 0.1, qz + 0.075);
    for (const l of d.levels) {
      const by = l.y + DOOR_H + 0.06;
      A('metal', d.x0 - 0.13, by, d.z1, d.x1 + 0.13, by + 0.13, d.z1 + 0.14);
      A('metal', d.x0 - 0.13, by, d.z0 - 0.14, d.x1 + 0.13, by + 0.13, d.z0);
      A('metal', d.x1, by, d.z0 - 0.13, d.x1 + 0.14, by + 0.13, d.z1 + 0.13);
      A('metal', d.x0 - 0.14, by, d.z0 - 0.13, d.x0, by + 0.13, d.z1 + 0.13);
      // 踢脚金属环 + 发光腰线
      A('metal', d.x0 - 0.13, l.y, d.z1, d.x1 + 0.13, l.y + 0.1, d.z1 + 0.14);
      A('metal', d.x0 - 0.13, l.y, d.z0 - 0.14, d.x1 + 0.13, l.y + 0.1, d.z0);
      A('metal', d.x1, l.y, d.z0 - 0.13, d.x1 + 0.14, l.y + 0.1, d.z1 + 0.13);
      A('metal', d.x0 - 0.14, l.y, d.z0 - 0.13, d.x0, l.y + 0.1, d.z1 + 0.13);
      A(gk, d.x0 - 0.04, by + 0.32, d.z1 + 0.14, d.x1 + 0.04, by + 0.38, d.z1 + 0.16);
      A(gk, d.x0 - 0.04, by + 0.32, d.z0 - 0.16, d.x1 + 0.04, by + 0.38, d.z0 - 0.14);
      A(gk, d.x1 + 0.14, by + 0.32, d.z0 - 0.04, d.x1 + 0.16, by + 0.38, d.z1 + 0.04);
      A(gk, d.x0 - 0.16, by + 0.32, d.z0 - 0.04, d.x0 - 0.14, by + 0.38, d.z1 + 0.04);
    }
    A('metal', d.x0 - 0.16, yTop, d.z0 - 0.16, d.x1 + 0.16, yTop + 0.12, d.z1 + 0.16);
    if (d.kiosk) {   // 地面玻璃电梯间：顶棚深色盖板 + 顶灯
      A('metal', d.x0 - 0.3, yTop + 0.12, d.z0 - 0.3, d.x1 + 0.3, yTop + 0.2, d.z1 + 0.3);
      A('dark', d.x0 - 0.12, yTop + 0.2, d.z0 - 0.12, d.x1 + 0.12, yTop + 0.24, d.z1 + 0.12);
      A(gk, d.x0 - 0.22, yTop + 0.245, d.z0 - 0.22, d.x1 + 0.22, yTop + 0.28, d.z0 - 0.14);
      A(gk, d.x0 - 0.22, yTop + 0.245, d.z1 + 0.14, d.x1 + 0.22, yTop + 0.28, d.z1 + 0.22);
    }
    // 井道导轨（内部深色竖条）
    A('dark', cx - 0.02, yBase, d.z0 + 0.02, cx + 0.02, yTop, d.z0 + 0.08);
    A('dark', cx - 0.02, yBase, d.z1 - 0.08, cx + 0.02, yTop, d.z1 - 0.02);
    // 井道外框阴影内衬（底坑）
    A('dark', d.x0 - 0.05, yBase, d.z0 - 0.05, d.x1 + 0.05, yBase + 0.06, d.z1 + 0.05);

    // ③ 每层：门套 / 门槛 / 按钮面板 / 楼层显示器 / 无障碍标牌
    e.levelInfo = [];
    for (let li = 0; li < d.levels.length; li++) {
      const l = d.levels[li];
      const sc = sideCenter(d, l.door);
      const ax = sc.ax, c = sc.along, out = sc.out;
      const outFaceX = sc.x + out[0] * 0.14, outFaceZ = sc.z + out[1] * 0.14;
      const addOut = (x, y, z, w, h, dpt, alongX = true) => {
        // 以门面外法线方向伸出的盒子（w 沿墙切向，dpt 沿法向）
        if (ax === 'x') { const z0 = Math.min(sc.z + out[1] * 0.1, sc.z + out[1] * (0.1 + dpt)); const z1 = Math.max(sc.z + out[1] * 0.1, sc.z + out[1] * (0.1 + dpt)); A('metal', c - w / 2, y - h / 2, z0, c + w / 2, y + h / 2, z1); }
        else { const x0 = Math.min(sc.x + out[0] * 0.1, sc.x + out[0] * (0.1 + dpt)); const x1 = Math.max(sc.x + out[0] * 0.1, sc.x + out[0] * (0.1 + dpt)); A('metal', x0, y - h / 2, c - w / 2, x1, y + h / 2, c + w / 2); }
      };
      // 门套（左右门柱）
      for (const sgn of [-1, 1]) {
        const cc = c + sgn * (DOOR_W / 2 + 0.06);
        if (ax === 'x') {
          const z0 = Math.min(sc.z, sc.z + out[1] * 0.22), z1 = Math.max(sc.z, sc.z + out[1] * 0.22);
          A('metal', cc - 0.07, l.y, z0, cc + 0.07, l.y + DOOR_H + 0.08, z1);
        } else {
          const x0 = Math.min(sc.x, sc.x + out[0] * 0.22), x1 = Math.max(sc.x, sc.x + out[0] * 0.22);
          A('metal', x0, l.y, cc - 0.07, x1, l.y + DOOR_H + 0.08, cc + 0.07);
        }
      }
      // 门槛板（外伸）
      if (ax === 'x') { const zz0 = Math.min(sc.z, sc.z + out[1] * 0.42), zz1 = Math.max(sc.z, sc.z + out[1] * 0.42); A('metal', c - DOOR_W / 2 - 0.08, l.y - 0.015, zz0, c + DOOR_W / 2 + 0.08, l.y + 0.022, zz1); }
      else { const xx0 = Math.min(sc.x, sc.x + out[0] * 0.42), xx1 = Math.max(sc.x, sc.x + out[0] * 0.42); A('metal', xx0, l.y - 0.015, c - DOOR_W / 2 - 0.08, xx1, l.y + 0.022, c + DOOR_W / 2 + 0.08); }
      // 按钮面板（门右侧 0.98m 处）
      const pc = c + 0.98;
      addOut(pc, l.y + 1.16, 0, 0.17, 0.3, 0.06);
      if (ax === 'x') {
        const zBtn = sc.z + out[1] * 0.175, zBtn0 = Math.min(zBtn, zBtn + out[1] * 0.02), zBtn1 = Math.max(zBtn, zBtn + out[1] * 0.02);
        A(gk, pc - 0.05, l.y + 1.17, zBtn0, pc + 0.05, l.y + 1.25, zBtn1);
        A('glow:#7dffb0', pc - 0.025, l.y + 1.3, zBtn0, pc + 0.025, l.y + 1.34, zBtn1);
      } else {
        const xBtn = sc.x + out[0] * 0.175, xBtn0 = Math.min(xBtn, xBtn + out[0] * 0.02), xBtn1 = Math.max(xBtn, xBtn + out[0] * 0.02);
        A(gk, xBtn0, l.y + 1.17, pc - 0.05, xBtn1, l.y + 1.25, pc + 0.05);
        A('glow:#7dffb0', xBtn0, l.y + 1.3, pc - 0.025, xBtn1, l.y + 1.34, pc + 0.025);
      }
      // 楼层显示器（独立 mesh：动态 Canvas）
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      const disp = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.27), mat);
      const dx = sc.x + out[0] * 0.155, dz = sc.z + out[1] * 0.155;
      disp.position.set(dx, l.y + DOOR_H + 0.33, dz);
      if (l.door === 'n') disp.rotation.y = 0; else if (l.door === 's') disp.rotation.y = Math.PI; else if (l.door === 'e') disp.rotation.y = Math.PI / 2; else disp.rotation.y = -Math.PI / 2;
      disp.material.depthTest = true;
      g.add(disp);
      e.levelInfo.push({ cv, tex, disp, sc });
      // 门扇实例记录（2 片）
      for (const leaf of [0, 1]) doorRecs.push({ e, li, leaf, side: l.door, c, ax, sc });
    }
    // 入口电梯标牌
    if (d.kiosk && m._signPlane) {
      const l0 = d.levels[0], sc0 = sideCenter(d, l0.door);
      const sg = m._signPlane(d.name.replace(' · 无障碍电梯', ''), d.accent, 2.4, 0.5, '♿ ELEVATOR · 24H');
      sg.position.set(sc0.x + sc0.out[0] * 0.3, l0.y + DOOR_H + 0.62, sc0.z + sc0.out[1] * 0.3);
      if (l0.door === 'n') sg.rotation.y = 0; else if (l0.door === 's') sg.rotation.y = Math.PI; else if (l0.door === 'e') sg.rotation.y = Math.PI / 2; else sg.rotation.y = -Math.PI / 2;
      // 只保留单面（避免挡显示器）
      sg.scale.set(0.9, 0.9, 0.9);
      g.add(sg);
    }

    // ④ 轿厢（合批：金属壳 + 玻璃 + 灯带）
      const hw = (d.x1 - d.x0) / 2 - 0.11, hd = (d.z1 - d.z0) / 2 - 0.11;
    const body = [], cglass = [], cglow = [];
    bx(body, -hw, -0.1, -hd, hw, 0.0, hd);                     // 地板
    bx(body, -hw, 2.18, -hd, hw, 2.28, hd);                    // 顶板
    for (const [qx, qz] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]]) bx(body, qx - 0.045, 0, qz - 0.045, qx + 0.045, 2.22, qz + 0.045);
    const sk = 0.16;
    bx(body, -hw, 0, hd - 0.035, hw, sk, hd); bx(body, -hw, 0, -hd, hw, sk, -hd + 0.035);
    bx(body, hw - 0.035, 0, -hd, hw, sk, hd); bx(body, -hw, 0, -hd, -hw + 0.035, sk, hd);
    // 扶手（四周中段，门侧留缺口）
    for (const [rx, ry, rz, sw, sh, sd] of [[0, 1.0, -hd + 0.06, hw * 2 - 0.08, 0.04, 0.04], [0, 1.0, hd - 0.06, hw * 2 - 0.08, 0.04, 0.04], [-hw + 0.06, 1.0, 0, 0.04, 0.04, hd * 2 - 0.08], [hw - 0.06, 1.0, 0, 0.04, 0.04, hd * 2 - 0.08]]) bx(body, rx - sw / 2, ry - sh / 2, rz - sd / 2, rx + sw / 2, ry + sh / 2, rz + sd / 2);
    // 玻璃围壁
    bx(cglass, -hw, sk, hd - 0.03, hw, 2.18, hd); bx(cglass, -hw, sk, -hd, hw, 2.18, -hd + 0.03);
    bx(cglass, hw - 0.03, sk, -hd, hw, 2.18, hd); bx(cglass, -hw, sk, -hd, -hw + 0.03, 2.18, hd);
    // 顶灯带 + 地脚氛围灯
    bx(cglow, -hw + 0.3, 2.155, -hd + 0.3, hw - 0.3, 2.18, hd - 0.3);
    bx(cglow, -hw + 0.1, 0.0, hd - 0.012, hw - 0.1, 0.025, hd + 0.01);
    bx(cglow, -hw + 0.1, 0.0, -hd - 0.01, hw - 0.1, 0.025, -hd + 0.012);
    const cabin = new THREE.Group();
    cabin.name = 'cabin_' + d.id;
    const addMerged = (arr, mat) => { if (!arr.length) return; const geo = mergeGeometries(arr, false); const mesh = new THREE.Mesh(geo, mat); cabin.add(mesh); };
    addMerged(body, ELEV_MATS.metal); addMerged(cglass, ELEV_MATS.glass); addMerged(cglow, ELEV_MATS.glow(d.accent));
    cabin.position.set(cx, d.levels[0].y, cz);
    g.add(cabin);
    e.cabin = cabin;

    // ⑤ 碰撞盒（整井道封闭，乘客不会踩空；打 ug 标记）
    const cb = m.addBox(d.x0 - 0.12, yBase, d.z0 - 0.12, d.x1 + 0.12, yTop + 0.12, d.z1 + 0.12, 'metal');
    if (cb) cb.ug = true;

    elevs.push(e);
  }

  // ⑥ 静态几何合并入地下组
  for (const [key, arr] of buckets) {
    if (!arr.length) continue;
    const geo = mergeGeometries(arr, false);
    let mat;
    if (key === 'glass') mat = ELEV_MATS.glass;
    else if (key === 'metal') mat = ELEV_MATS.metal;
    else if (key === 'dark') mat = ELEV_MATS.dark;
    else if (key.startsWith('glow:')) mat = ELEV_MATS.glow('#' + key.slice(5));
    else mat = ELEV_MATS.metal;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'elev_' + key;
    mesh.frustumCulled = false;
    g.add(mesh);
    for (const gg of arr) gg.dispose && gg.dispose();
  }

  // ⑦ 门扇 InstancedMesh（所有电梯所有层 2 片门扇 → 1 个 draw call）
  const doorGeo = new THREE.BoxGeometry(1, 1, 1);
  const doorInst = new THREE.InstancedMesh(doorGeo, ELEV_MATS.door, doorRecs.length);
  doorInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  doorInst.frustumCulled = false; doorInst.name = 'elev_doors';
  g.add(doorInst);
  doorRecs.forEach((r, i) => { r.idx = i; _setDoorInstance(doorInst, r, 0, dummy); });
  doorInst.instanceMatrix.needsUpdate = true;

  const sys = {
    isElevators: true, defs, elevs, doorInst, doorRecs, dummy, bound: null, near: null, _flashT: 0,
    player: null, hud: null, sfx: null,
  };
  for (const e of elevs) _drawIndicator(e);
  // 初始显示
  for (const e of elevs) { e._indDirty = false; }
  return sys;
}

/* 共享材质（全系统合计只多 ~10 个材质 / 十几个 draw call） */
const ELEV_MATS = {
  metal: new THREE.MeshStandardMaterial({ color: 0x8e99a4, roughness: 0.34, metalness: 0.84 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1c232b, roughness: 0.62, metalness: 0.4 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9fd9ff, roughness: 0.06, metalness: 0.22, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
  door: new THREE.MeshStandardMaterial({ color: 0xb7d4e2, roughness: 0.22, metalness: 0.68, emissive: 0x11303f, emissiveIntensity: 0.55 }),
  _glow: {},
  glow(hex) { let m = this._glow[hex]; if (!m) { m = this._glow[hex] = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex) }); } return m; },
};

function _setDoorInstance(inst, r, open, dummy) {
  const lv = r.e.levels[r.li];
  const sc = r.sc;
  const shift = 0.375 + open * 0.66;
  const sgn = r.leaf === 0 ? -1 : 1;
  const along = r.c + sgn * shift;
  if (r.ax === 'x') {
    dummy.position.set(along, lv.y + DOOR_H / 2, r.sc.z + sc.out[1] * 0.06);
    dummy.scale.set(0.70, DOOR_H - 0.04, 0.055);
  } else {
    dummy.position.set(r.sc.x + sc.out[0] * 0.06, lv.y + DOOR_H / 2, along);
    dummy.scale.set(0.055, DOOR_H - 0.04, 0.70);
  }
  dummy.rotation.set(0, 0, 0);
  dummy.updateMatrix();
  inst.setMatrixAt(r.idx, dummy.matrix);
}

function _drawIndicator(e) {
  const moving = e.state === 'busy' && e.ride && (e.ride.phase === 'call' || e.ride.phase === 'move');
  const toIdx = moving ? e.ride.dest : e.at;
  const cur = e.levels[e.at], tgt = e.levels[toIdx];
  const txt = moving ? (tgt.y > cur.y ? '▲ ' : '▼ ') + tgt.tag : cur.tag;
  for (const li of e.levelInfo) {
    const x = li.cv.getContext('2d'), W = 256, H = 64;
    x.fillStyle = '#0b1218'; x.fillRect(0, 0, W, H);
    x.strokeStyle = e.accent; x.lineWidth = 3; x.strokeRect(2, 2, W - 4, H - 4);
    x.fillStyle = e.accent; x.font = 'bold 20px ui-monospace,Consolas,monospace'; x.textBaseline = 'middle'; x.textAlign = 'left';
    x.fillText('ELEV', 14, H / 2 + 1);
    x.fillStyle = '#eaf6ff'; x.font = 'bold 34px ui-monospace,Consolas,monospace'; x.textAlign = 'right';
    x.fillText(txt, W - 14, H / 2 + 2);
    if (li.tex) li.tex.needsUpdate = true;
  }
}

/* ══════════════ 运行时控制器（main.js 绑定玩家后启用） ══════════════ */
export function bindElevators(sys, opts) {
  sys.player = opts.player; sys.hud = opts.hud; sys.sfx = opts.sfx; sys.bound = true;
  return sys;
}

const _tmpW = { x: 0, y: 0, z: 0 };
function _ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

export function elevatorNear(sys) {
  const p = sys.player; if (!p || !p.alive || p.sit || p.ride || p.inVehicle || p.aaman) return null;
  let best = null, bd = Infinity;
  for (const e of sys.elevs) {
    for (let li = 0; li < e.levels.length; li++) {
      const l = e.levels[li];
      if (Math.abs(p.pos.y - l.y) > 1.7) continue;
      const d2 = (p.pos.x - l.exit[0]) ** 2 + (p.pos.z - l.exit[1]) ** 2;
      if (d2 < 2.1 * 2.1 && d2 < bd) { bd = d2; best = { e, li }; }
    }
  }
  return best;
}

export function elevatorPrompt(sys) {
  const p = sys.player;
  if (p && p.elevator) return '';
  const nr = elevatorNear(sys); if (!nr) return '';
  const e = nr.e, l = e.levels[nr.li], dest = e.levels[1 - nr.li];
  if (e.state !== 'idle') return `电梯运行中 · ${e.name}`;
  if (sys.gateBlock) { const gb = sys.gateBlock(e, nr.li, 1 - nr.li); if (gb) return gb; }   // v4.61：封印锁（如远古遗迹升降机需 3 把古钥）
  return `按 F 乘坐电梯 → ${dest.label}（${e.name}）`;
}

export function elevatorTryUse(sys) {
  const nr = elevatorNear(sys); if (!nr) return false;
  const e = nr.e, p = sys.player;
  if (e.state !== 'idle') { sys.sfx && sys.sfx.play && sys.sfx.play('beep', { vol: 0.4 }); return true; }
  const li = nr.li, dest = 1 - li;
  if (sys.gateBlock) {   // v4.61：被封印的楼层不可乘坐
    const gb = sys.gateBlock(e, li, dest);
    if (gb) { sys.sfx && sys.sfx.play && sys.sfx.play('deny', { vol: 0.7 }); sys.hud && sys.hud.notify && sys.hud.notify(gb, 'warn'); return true; }
  }
  const l0 = e.levels[li], ld = e.levels[dest];
  const startPhase = (e.at === li) ? 'openIn' : 'call';
  const fromY0 = e.cabinY, toY0 = (e.at === li) ? e.cabinY : l0.y;
  e.ride = {
    li, dest, phase: startPhase, t: 0,
    // v4.47 修复：openIn 也必须带 dur（此前缺省 undefined → r.t >= undefined 恒为 false，电梯卡在开门前）
    dur: startPhase === 'openIn' ? 0.46 : Math.max(0.3, Math.abs(toY0 - fromY0) * 0.17 + 0.55),
    fromY: fromY0, toY: toY0,
    start: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw },
    destY: ld.y,
  };
  e.state = 'busy'; e.doorLevel = li; e.doorOpen = 0;
  // 面向轿厢门
  const sc = sideCenter(e, l0.door);
  const faceDx = sc.x - l0.exit[0], faceDz = sc.z - l0.exit[1];
  const yaw0 = Math.atan2(-faceDx, -faceDz);
  p.yaw = yaw0;
  p.elevator = { w: { x: p.pos.x, y: p.pos.y, z: p.pos.z }, yaw: yaw0, sys, name: e.name };
  p.vel && p.vel.set(0, 0, 0);
  sys.sfx && sys.sfx.play && sys.sfx.play('click', { vol: 0.45 });
  if (e.ride.phase === 'openIn') sys.sfx && sys.sfx.play && sys.sfx.play('elev_ding', { vol: 0.55 });
  if (e.ride.phase === 'call') { e.ride.dur = Math.abs(e.ride.toY - e.ride.fromY) * 0.17 + 0.55; sys.sfx && sys.sfx.play && sys.sfx.play('elev_hum', { vol: 0.35, rate: 1.0 }); sys.hud && sys.hud.notify(`🛗 ${e.name} · 正在呼梯…`, ''); }
  _drawIndicator(e);
  return true;
}

export function updateElevators(sys, dt) {
  dt = Math.min(0.05, Math.max(0, dt || 0));
  const dummy = sys.dummy, inst = sys.doorInst, p = sys.player;
  for (const e of sys.elevs) {
    const cx = (e.x0 + e.x1) / 2, cz = (e.z0 + e.z1) / 2;
    if (e.state !== 'busy' || !e.ride) {
      // 空闲：门保持关闭（若之前有残余开启量则归零）
      if (e.doorOpen !== 0) { e._applyDoor = true; e.doorOpen = 0; }
    } else {
      const r = e.ride, ph = r.phase;
      r.t += dt;
      if (ph === 'call') {
        const k = Math.min(1, r.t / r.dur), ek = _ease(k);
        e.cabinY = r.fromY + (r.toY - r.fromY) * ek;
        e.cabin.position.y = e.cabinY;
        if (k >= 1) {
          e.at = r.li; e.doorLevel = r.li; e.doorOpen = 0; r.phase = 'openIn'; r.t = 0; r.dur = 0.46;
          sys.sfx && sys.sfx.play && sys.sfx.play('elev_ding', { vol: 0.55 }); _drawIndicator(e);
        }
      } else if (ph === 'openIn') {
        e.doorOpen = Math.min(1, r.t / r.dur); e._applyDoor = true;
        if (r.t >= r.dur) {
          r.phase = 'board'; r.t = 0; r.dur = 0.5;
          const sd = sideCenter(e, e.levels[r.dest].door);
          r.boardYaw = Math.atan2(-sd.out[0], -sd.out[1]);
          // 进轿厢时面朝轿厢内部（背对入门，面向目的层门方向）
          const dxd = cx - e.levels[r.li].exit[0], dzd = cz - e.levels[r.li].exit[1];
          r.boardYaw = Math.atan2(-dxd, -dzd);
          sys.sfx && sys.sfx.play && sys.sfx.play('door', { vol: 0.35 });
          sys.hud && sys.hud.notify(`🛗 ${e.name} · 开门（前往 ${e.levels[r.dest].label}）`, '');
        }
      } else if (ph === 'board') {
        const k = _ease(Math.min(1, r.t / r.dur));
        const ex = e.levels[r.li].exit;
        if (p && p.elevator) {
          p.elevator.w.x = ex[0] + (cx - ex[0]) * k;
          p.elevator.w.z = ex[1] + (cz - ex[1]) * k;
          p.elevator.w.y = e.levels[r.li].y + 0.02;
          const y0 = Math.atan2(-(sideCenter(e, e.levels[r.li].door).out[0]), -(sideCenter(e, e.levels[r.li].door).out[1]));
          // 朝门方向 yaw（与前面一致）：进入时转向面向门/内部
          const startYaw = p.elevator.yaw;
          let dy = r.boardYaw - startYaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
          p.elevator.yaw = startYaw + dy * k;
        }
        if (r.t >= r.dur) { r.phase = 'closeDoor'; r.t = 0; r.dur = 0.44; }
      } else if (ph === 'closeDoor') {
        e.doorOpen = Math.max(0, 1 - r.t / r.dur); e._applyDoor = true;
        if (r.t >= r.dur) {
          r.phase = 'move'; r.t = 0; r.fromY = e.cabinY; r.toY = e.levels[r.dest].y;
          r.dur = Math.abs(r.toY - r.fromY) * 0.17 + 0.65;
          sys.sfx && sys.sfx.play && sys.sfx.play('elev_hum', { vol: 0.42, rate: 0.95 });
          _drawIndicator(e);
        }
      } else if (ph === 'move') {
        const k = Math.min(1, r.t / r.dur), ek = _ease(k);
        e.cabinY = r.fromY + (r.toY - r.fromY) * ek;
        e.cabin.position.y = e.cabinY;
        if (p && p.elevator) { p.elevator.w.x = cx; p.elevator.w.z = cz; p.elevator.w.y = e.cabinY + 0.02; }
        if (k >= 1) {
          e.at = r.dest; e.doorLevel = r.dest; e.doorOpen = 0; r.phase = 'openOut'; r.t = 0; r.dur = 0.46;
          const ld = e.levels[r.dest];
          sys.sfx && sys.sfx.play && sys.sfx.play('elev_ding', { vol: 0.6 });
          sys.hud && sys.hud.notify(`🛗 到达 ${ld.label}`, 'kill');
          _drawIndicator(e);
        }
      } else if (ph === 'openOut') {
        e.doorOpen = Math.min(1, r.t / r.dur); e._applyDoor = true;
        if (p && p.elevator) {
          // 出梯前转向目的层门外方向
          const ld = e.levels[r.dest];
          let dy = ld.yaw - p.elevator.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
          p.elevator.yaw += dy * Math.min(1, dt * 7);
        }
        if (r.t >= r.dur) { r.phase = 'exit'; r.t = 0; r.dur = 0.46; sys.sfx && sys.sfx.play && sys.sfx.play('door', { vol: 0.35 }); }
      } else if (ph === 'exit') {
        const k = _ease(Math.min(1, r.t / r.dur));
        const ld = e.levels[r.dest];
        if (p && p.elevator) {
          p.elevator.w.x = cx + (ld.exit[0] - cx) * k;
          p.elevator.w.z = cz + (ld.exit[1] - cz) * k;
          p.elevator.w.y = ld.y + 0.02;
          let dy = ld.yaw - p.elevator.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
          p.elevator.yaw += dy * Math.min(1, dt * 10);
        }
        if (r.t >= r.dur) {
          const ld = e.levels[r.dest];
          if (p && p.elevator) {
            p.elevator = null;
            p.pos.set(ld.exit[0], ld.y, ld.exit[1]); p.vel && p.vel.set(0, 0, 0); p.onGround = true; p.yaw = ld.yaw;
            if (p.char && p.physics && p.physics.teleportCharacter) { try { p.physics.teleportCharacter(p.char, ld.exit[0], ld.y + 0.02, ld.exit[1]); } catch (err) {} }
            if (p.vm) p.vm.visible = true;
          }
          e.doorLevel = r.dest; e.doorOpen = 1; e._applyDoor = true;
          r.phase = 'idleOpen'; r.t = 0; r.dur = 1.0;
        }
      } else if (ph === 'idleOpen') {
        if (r.t >= r.dur) {
          e.ride = null; e.state = 'idle'; e.doorOpen = 1; e._applyDoor = true;
          _drawIndicator(e);
        }
      }
    }
    // 应用门实例
    if (e._applyDoor) {
      for (const dr of sys.doorRecs) if (dr.e === e && dr.li === e.doorLevel) _setDoorInstance(inst, dr, e.doorOpen, dummy);
      if (e._applyDoorClose) for (const dr of sys.doorRecs) if (dr.e === e && dr.li !== e.doorLevel) _setDoorInstance(inst, dr, 0, dummy);
      inst.instanceMatrix.needsUpdate = true;
      e._applyDoor = false;
    }
  }
  // 空闲后自动完全关门（简单：对已 idle 且门开着的电梯）
  for (const e of sys.elevs) {
    if (!e.ride && e.state === 'idle' && e.doorOpen > 0) {
      e.doorOpen = 0; e._applyDoor = true;
      for (const dr of sys.doorRecs) if (dr.e === e) _setDoorInstance(inst, dr, 0, dummy);
      inst.instanceMatrix.needsUpdate = true; e._applyDoor = false;
    }
  }
  if (sys.player && sys.player.elevator) {
    // 玩家分支在 player.update 中读取 player.elevator.w / yaw
  }
}
