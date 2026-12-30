// ═══════════════════════════════════════════════════════════
// v2.8：高架快速路系统（十字高架 · 立体交通）
//   · 十字高架：沿 x=0 与 z=0 两条大动脉，从 −306 到 +306（全长 612m），桥面顶 y=8.6m、宽 9.2m
//   · 双向四车道（双黄线 + 车道分界虚线 + 白色边线）· 两侧 1.15m 高防撞护栏（可挡车挡人，跳不过去）
//   · 双柱门式桥墩（柱落在 x=±3.9 的路肩，避开警车 / 车流中心线）· 墩身黄黑反光条
//   · 4 条载具匝道（沿桥侧并行 · 阶梯式 AABB 踏步 1.7m 踏面 / 0.141m 级高 → 真轮式载具可开上开下）
//   · 8 座人行楼梯塔（0.374m 级高 ≤ 角色自动上台阶 0.42m · 混凝土梯井 + 顶部平台直接接桥面）
//   · 桥面：路灯 24 盏 · 龙门架指示牌 2 座 · 应急箱 / 工具柜搜刮点 4 个 · 高架养护工 NPC 6 名 + 桥面人行道 4 条
//   · 桥面停放可驾驶载具 2 辆（y=8.6 起落，vehicles.js 支持 spawn.y）
// 由 districts.js 在 buildExpansion 之后、区域归属之前调用：buildElevated(m, H)
// ═══════════════════════════════════════════════════════════
import * as THREE from 'three';

export function buildElevated(m, H) {
  const { g, T, rnd, matS, box, cyl } = H;
  const st = { colliders: 0, steps: 0, ramps: 0, stairs: 0, piers: 0, lamps: 0, loot: 0, npc: 0, vehicles: 0, walkPaths: 0 };
  const c0 = m.colliders.length, l0 = m.lootSpots.length, n0 = m.npcSpots.length, v0 = m.vehicleSpawns.length;

  const DY = 8.6;        // 桥面顶面高度
  const TH = 0.5;        // 桥面板厚
  const HW = 4.6;        // 桥面半宽（9.2m 宽）
  const END = 306;       // 桥臂两端
  const RW = 4.6;        // 匝道宽
  const RAIL_H = 1.15;   // 护栏高出桥面（跳跃最高 1.03m → 跳不过去）
  const MAT = {
    deck: matS(0x34373c, { rough: 0.95 }),
    slab: matS(0x7c8085, { rough: 0.92, metal: 0.04 }),
    rail: matS(0xb9bec4, { rough: 0.78, metal: 0.12 }),
    railTop: matS(0x2b323a, { rough: 0.45, metal: 0.7 }),
    pier: matS(0x9b9c98, { rough: 0.94 }),
    step: matS(0x8a8d90, { rough: 0.95 }),
    stepEdge: matS(0xe0b62a, { rough: 0.7 }),
    dark: matS(0x262b31, { rough: 0.6, metal: 0.5 }),
    pole: matS(0x3a424c, { rough: 0.5, metal: 0.65 }),
    glow: new THREE.MeshStandardMaterial({ color: 0xfff3cf, emissive: 0xffe6a8, emissiveIntensity: 2.6, roughness: 0.4 }),
    refl: new THREE.MeshStandardMaterial({ color: 0xf2c531, emissive: 0xd8a514, emissiveIntensity: 0.8, roughness: 0.5 }),
    wall: matS(0x8e9196, { rough: 0.96 }),
  };

  // 写碰撞盒 + 记数
  const AABB = (x0, y0, z0, x1, y1, z1, mat = 'concrete') => m.addBox(x0, y0, z0, x1, y1, z1, mat);
  const vbox = (cx, cy, cz, w, h, d, mat, ry = 0) => box(cx, cy, cz, w, h, d, mat, ry);

  /* ───────────── ① 桥面铺装贴图（双黄线 + 车道虚线 + 边线；U = 横向 9.2m，V = 纵向 12m/格） ───────────── */
  const deckTexBase = m._canvasTex(128, 256, (ctx, W, Hp) => {
    ctx.fillStyle = '#34373c'; ctx.fillRect(0, 0, W, Hp);
    for (let i = 0; i < 700; i++) { const v = 60 + (rnd() * 70 | 0); ctx.fillStyle = `rgba(${v},${v},${v + 6},${0.05 + rnd() * 0.08})`; ctx.fillRect(rnd() * W, rnd() * Hp, 2, 2); }
    // 双黄中心线
    ctx.fillStyle = '#e8c33a'; ctx.fillRect(W / 2 - 5, 0, 3, Hp); ctx.fillRect(W / 2 + 2, 0, 3, Hp);
    // 车道分界虚线（两条）
    ctx.fillStyle = 'rgba(236,238,240,0.86)';
    for (const lx of [W * 0.25, W * 0.75]) { for (let y = 10; y < Hp; y += 128) ctx.fillRect(lx - 2, y, 4, 64); }
    // 边缘实线
    ctx.fillStyle = 'rgba(232,234,236,0.9)'; ctx.fillRect(5, 0, 4, Hp); ctx.fillRect(W - 9, 0, 4, Hp);
  });
  deckTexBase.wrapS = deckTexBase.wrapT = THREE.RepeatWrapping;
  const deckPlane = (x0, z0, x1, z1, y, alongZ) => {
    const tx = deckTexBase.clone(); tx.needsUpdate = true;
    const along = alongZ ? (z1 - z0) : (x1 - x0);
    tx.repeat.set(1, Math.max(1, along / 12));
    const mat = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.94, metalness: 0.03 });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(alongZ ? (x1 - x0) : (x1 - x0), alongZ ? (z1 - z0) : (z1 - z0)), mat);
    p.rotateX(-Math.PI / 2);
    if (!alongZ) p.rotateZ(Math.PI / 2);   // 横向桥臂：贴图转 90°（车道线沿 x 方向）
    p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    p.receiveShadow = true; g.add(p);
    return p;
  };

  /* ───────────── ② 桥面板 + 桥底 + 护栏缺口登记 ───────────── */
  // 护栏缺口（每条桥臂 4 个侧面：NS 桥的东/西侧、EW 桥的北/南侧）
  const GAPS = {
    nsE: [[280, 306], [-129.5, -127.1], [127.1, 129.5]],                 // 南臂载具匝道口 + 2 座楼梯口
    nsW: [[-306, -280], [-129.5, -127.1], [253.1, 255.5]],               // 北臂载具匝道口 + 2 座楼梯口
    ewN: [[280, 306], [-255.5, -253.1], [127.1, 129.5]],                 // 东臂载具匝道口 + 2 座楼梯口
    ewS: [[-306, -280], [-129.5, -127.1], [253.1, 255.5]],               // 西臂载具匝道口 + 2 座楼梯口
  };

  // 桥面板（NS 臂：x −4.6..4.6 · z −306..306；EW 臂：x −306..306 · z −4.6..4.6）
  AABB(-HW, DY - TH, -END, HW, DY, END, 'concrete');
  AABB(-END, DY - TH, -HW, END, DY, HW, 'concrete');
  vbox(0, DY - TH / 2, 0, HW * 2, TH, END * 2, MAT.slab);
  vbox(0, DY - TH / 2, 0, END * 2, TH, HW * 2, MAT.slab);
  deckPlane(-HW, -END, HW, END, DY + 0.02, true);
  deckPlane(-END, -HW, END, HW, DY + 0.02, false);
  // 四条桥臂端头挡墙（车辆冲不出去）
  AABB(-HW, DY, -END, HW, DY + RAIL_H, -END + 0.32, 'concrete');
  AABB(-HW, DY, END - 0.32, HW, DY + RAIL_H, END, 'concrete');
  AABB(-END, DY, -HW, -END + 0.32, DY + RAIL_H, HW, 'concrete');
  AABB(END - 0.32, DY, -HW, END, DY + RAIL_H, HW, 'concrete');
  vbox(0, DY + 0.55, -END + 0.16, HW * 2, 1.1, 0.32, MAT.rail); vbox(0, DY + 0.55, END - 0.16, HW * 2, 1.1, 0.32, MAT.rail);
  vbox(-END + 0.16, DY + 0.55, 0, 0.32, 1.1, HW * 2, MAT.rail); vbox(END - 0.16, DY + 0.55, 0, 0.32, 1.1, HW * 2, MAT.rail);
  m.radarRects.push({ x0: -HW, z0: -END, x1: HW, z1: END, type: 'road' });
  m.radarRects.push({ x0: -END, z0: -HW, x1: END, z1: HW, type: 'road' });
  // 桥底小号梁（每 12m 一道横梁，纯装饰增强立体感）
  for (let z = -294; z <= 294; z += 24) if (Math.abs(z) > 8) vbox(0, DY - TH - 0.22, z, HW * 2 - 0.5, 0.44, 0.55, MAT.slab);
  for (let x = -294; x <= 294; x += 24) if (Math.abs(x) > 8) vbox(x, DY - TH - 0.22, 0, 0.55, 0.44, HW * 2 - 0.5, MAT.slab);

  // 护栏：沿 bbox 长轴分段（挖掉缺口），混凝土防撞墙 0.30 厚 + 金属扶手
  const railSeg = (key, axis, side, gaps) => {
    const segs = [];
    let cur = -END;
    for (const [ga, gb] of gaps.slice().sort((a, b) => a[0] - b[0])) {
      if (ga > cur) segs.push([cur, ga]);
      cur = Math.max(cur, gb);
    }
    if (cur < END) segs.push([cur, END]);
    for (const [a, b] of segs) {
      if (b - a < 0.4) continue;
      const mid = (a + b) / 2, len = b - a;
      if (axis === 'z') {   // NS 臂：护栏沿 z 延伸，位于 x = side*(HW-0.15)
        const xc = side * (HW - 0.15);
        AABB(xc - 0.15, DY, a, xc + 0.15, DY + RAIL_H, b, 'concrete');
        vbox(xc, DY + 0.38, mid, 0.30, 0.76, len, MAT.rail);
        vbox(xc, DY + 1.04, mid, 0.16, 0.10, len, MAT.railTop);
        // 顶部反光条（每 6m 一粒）
        for (let p = a + 3; p < b - 1; p += 6) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.5), MAT.refl); r.position.set(xc, DY + 0.80, p); g.add(r); }
      } else {              // EW 臂：护栏沿 x 延伸，位于 z = side*(HW-0.15)
        const zc = side * (HW - 0.15);
        AABB(a, DY, zc - 0.15, b, DY + RAIL_H, zc + 0.15, 'concrete');
        vbox(mid, DY + 0.38, zc, len, 0.76, 0.30, MAT.rail);
        vbox(mid, DY + 1.04, zc, len, 0.10, 0.16, MAT.railTop);
        for (let p = a + 3; p < b - 1; p += 6) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.32), MAT.refl); r.position.set(p, DY + 0.80, zc); g.add(r); }
      }
    }
  };
  railSeg('nsE', 'z', +1, GAPS.nsE);
  railSeg('nsW', 'z', -1, GAPS.nsW);
  railSeg('ewN', 'x', -1, GAPS.ewN);
  railSeg('ewS', 'x', +1, GAPS.ewS);

  /* ───────────── ③ 门式桥墩（双柱 x=±3.9，避开路中心；帽梁托住桥面板） ───────────── */
  const pierAt = (axis, pos) => {
    if (axis === 'z') {
      for (const s of [-1, 1]) {
        const xc = s * 3.9;
        AABB(xc - 0.42, 0, pos - 0.42, xc + 0.42, DY - TH - 0.45, pos + 0.42, 'concrete');
        vbox(xc, (DY - TH - 0.45) / 2, pos, 0.84, DY - TH - 0.45, 0.84, MAT.pier);
        // 墩底承台 + 黄黑反光条
        vbox(xc, 0.22, pos, 1.25, 0.44, 1.25, MAT.pier);
        for (const yy of [0.75, 1.05]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 0.88), MAT.refl); r.position.set(xc, yy, pos); g.add(r); }
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.5, 0.86), MAT.dark); band.position.set(xc, DY - TH - 1.0, pos); g.add(band);
      }
      AABB(-4.55, DY - TH - 0.45, pos - 0.42, 4.55, DY - TH, pos + 0.42, 'concrete');
      vbox(0, DY - TH - 0.225, pos, 9.1, 0.45, 0.84, MAT.pier);
    } else {
      for (const s of [-1, 1]) {
        const zc = s * 3.9;
        AABB(pos - 0.42, 0, zc - 0.42, pos + 0.42, DY - TH - 0.45, zc + 0.42, 'concrete');
        vbox(pos, (DY - TH - 0.45) / 2, zc, 0.84, DY - TH - 0.45, 0.84, MAT.pier);
        vbox(pos, 0.22, zc, 1.25, 0.44, 1.25, MAT.pier);
        for (const yy of [0.75, 1.05]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 0.88), MAT.refl); r.position.set(pos, yy, zc); g.add(r); }
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.5, 0.86), MAT.dark); band.position.set(pos, DY - TH - 1.0, zc); g.add(band);
      }
      AABB(pos - 0.42, DY - TH - 0.45, -4.55, pos + 0.42, DY - TH, 4.55, 'concrete');
      vbox(pos, DY - TH - 0.225, 0, 0.84, 0.45, 9.1, MAT.pier);
    }
    st.piers++;
  };
  for (let z = -290; z <= 290; z += 30) if (Math.abs(z) > 16 && Math.abs(z) < 284) pierAt('z', z);
  for (let x = -290; x <= 290; x += 30) if (Math.abs(x) > 16 && Math.abs(x) < 284) pierAt('x', x);

  /* ───────────── ④ 载具匝道（沿桥侧并行：60 级踏步 1.7m 踏面 / 0.141m 级高 + 顶部 26m 汇入平台 + 阶梯防撞护栏） ───────────── */
  // arm: 'NS' | 'EW'；side: ±1（NS 为 x 侧，EW 为 z 侧）；top: 顶部坐标（±280）；asc: 上坡方向（+1/-1 沿桥轴向）
  const buildRamp = (arm, side, top, asc) => {
    const alongZ = arm === 'NS';
    const NSTEP = 60, TREAD = 1.7, RISE = DY / 61.0;   // 级高 0.141m（真轮式载具也能滚上去）
    const bot = top - asc * (NSTEP * TREAD);           // 底部坐标（= ±178）
    const lat0 = side > 0 ? HW : -(HW + RW), lat1 = side > 0 ? HW + RW : -HW;
    const apronA = top, apronB = asc > 0 ? top + (END - top) : top - (END - Math.abs(top)); // 顶部 26m 平台延伸到桥臂端头
    // 写一个「沿轴 a..b、横向 lat0..lat1」的盒（碰撞 + 视觉）
    const put = (a, b, l0, l1, y0, y1, mat, collide = true) => {
      let cb = null;
      if (alongZ) {
        if (collide) cb = AABB(l0, y0, a, l1, y1, b, 'concrete');
        vbox((l0 + l1) / 2, (y0 + y1) / 2, (a + b) / 2, l1 - l0, y1 - y0, b - a, mat);
      } else {
        if (collide) cb = AABB(a, y0, l0, b, y1, l1, 'concrete');
        vbox((a + b) / 2, (y0 + y1) / 2, (l0 + l1) / 2, b - a, y1 - y0, l1 - l0, mat);
      }
      return cb;
    };
    // ① 顶部汇入平台（y 8.1..8.6 与主桥面齐平）
    const a0 = Math.min(apronA, apronB), a1 = Math.max(apronA, apronB);
    put(a0, a1, lat0, lat1, DY - TH, DY, MAT.slab);
    if (alongZ) deckPlane(lat0, a0, lat1, a1, DY + 0.02, true);
    else deckPlane(a0, lat0, a1, lat1, DY + 0.02, false);
    // 平台外缘护栏（横向外侧）与端头挡墙
    const outL = side > 0 ? HW + RW : -(HW + RW);
    const railPut = (a, b, l0, l1, y0, y1, mat) => put(a, b, l0, l1, y0, y1, mat, true);
    railPut(a0, a1, outL - 0.15, outL + 0.15, DY, DY + RAIL_H, MAT.rail);
    // 平台外端挡墙（防冲出）
    if (alongZ) AABB(lat0, DY, asc > 0 ? END - 0.3 : -END, lat1, DY + RAIL_H, asc > 0 ? END : -END + 0.3, 'concrete');
    else AABB(asc > 0 ? END - 0.3 : -END, DY, lat0, asc > 0 ? END : -END + 0.3, DY + RAIL_H, lat1, 'concrete');
    // ② 60 级踏步（每级实心墩台，0..top）
    for (let j = 0; j < NSTEP; j++) {
      const topY = (j + 1) * RISE;
      const ca = bot + asc * (j * TREAD), cb = bot + asc * ((j + 1) * TREAD);
      const s0 = Math.min(ca, cb), s1 = Math.max(ca, cb);
      put(s0, s1, lat0, lat1, 0, topY, MAT.step, true);
      // 踏面前缘黄色警示条（纯视觉）
      if (alongZ) vbox((lat0 + lat1) / 2, topY + 0.012, s0 + 0.09, RW - 0.06, 0.024, 0.18, MAT.stepEdge);
      else vbox(s0 + 0.09, topY + 0.012, (lat0 + lat1) / 2, 0.18, 0.024, RW - 0.06, MAT.stepEdge);
      st.steps++;
      // 两侧阶梯防撞护栏（高出踏面 0.95m）
      for (const [r0, r1] of [[lat0 - 0.0, lat0 + 0.26], [lat1 - 0.26, lat1]]) {
        put(s0, s1, r0, r1, topY - 0.2, topY + 0.95, MAT.rail, true);
      }
    }
    // ③ 平台内侧（靠桥一侧）护栏（沿桥侧直臂段其实已有主桥护栏 → 平台下方悬空段由桥面护栏覆盖，不重复）
    //   底部提示牌
    const sx = alongZ ? (side > 0 ? HW + RW + 0.6 : -(HW + RW) - 0.6) : bot;
    const sz = alongZ ? bot : (side > 0 ? HW + RW + 0.6 : -(HW + RW) - 0.6);
    const sg = m._signPlane('高架快速路 入口', '#ffd23d', 4.6, 0.95, 'ELEVATED RAMP · 载具专用 · 限速 40', true);
    sg.position.set(sx, 2.6, sz);
    sg.rotation.y = alongZ ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : (side > 0 ? Math.PI : 0);
    g.add(sg);
    for (const o of [-2.2, 2.2]) {   // 两根立柱
      const px = alongZ ? sx : sx + o, pz = alongZ ? sz + o : sz;
      cyl(px, pz, 0.09, 0.11, 2.4, 1.2, MAT.pole, 10);
    }
    m.radarRects.push(alongZ
      ? { x0: Math.min(lat0, lat1), z0: Math.min(bot, apronB), x1: Math.max(lat0, lat1), z1: Math.max(bot, apronB), type: 'road' }
      : { x0: Math.min(bot, apronB), z0: Math.min(lat0, lat1), x1: Math.max(bot, apronB), z1: Math.max(lat0, lat1), type: 'road' });
    st.ramps++;
  };
  buildRamp('NS', -1, -280, -1);   // 北臂 · 西侧（z −280 → −178）
  buildRamp('NS', +1, 280, +1);    // 南臂 · 东侧（z 280 → 178）
  buildRamp('EW', -1, 280, +1);    // 东臂 · 北侧（x 280 → 178）
  buildRamp('EW', +1, -280, -1);   // 西臂 · 南侧（x −280 → −178）

  /* ───────────── ⑤ 人行楼梯塔（22 级 × 0.374m 级高 / 0.7m 踏面 + 顶部平台 + 三面混凝土井壁，顶部直接接桥面） ───────────── */
  const buildStair = (arm, side, cBot, asc) => {
    const alongZ = arm === 'NS';
    const NSTEP = 22, TREAD = 0.7, RISE = DY / 23.0;   // 级高 0.374m ≤ 0.42m 自动上台阶
    const W0 = HW, W1 = HW + 0.26 + 2.2 + 0.22;        // 井宽：内壁 0.26 + 净宽 2.2 + 外壁 0.22 → 外沿 7.28
    const lat0 = side > 0 ? W0 : -W1, lat1 = side > 0 ? W1 : -W0;
    const lIn0 = side > 0 ? W0 : -W0 - 0.26, lIn1 = side > 0 ? W0 + 0.26 : -W0;        // 靠桥内壁
    const lOut0 = side > 0 ? W1 - 0.22 : -W1, lOut1 = side > 0 ? W1 : -W1 + 0.22;      // 外侧壁
    const put = (a, b, l0, l1, y0, y1, mat, collide = true) => {
      let cb = null;
      if (alongZ) {
        if (collide) cb = AABB(l0, y0, a, l1, y1, b, 'concrete');
        vbox((l0 + l1) / 2, (y0 + y1) / 2, (a + b) / 2, l1 - l0, y1 - y0, b - a, mat);
      } else {
        if (collide) cb = AABB(a, y0, l0, b, y1, l1, 'concrete');
        vbox((a + b) / 2, (y0 + y1) / 2, (l0 + l1) / 2, b - a, y1 - y0, l1 - l0, mat);
      }
      return cb;
    };
    const landA = cBot + asc * (NSTEP * TREAD);        // 平台起点
    const landB = landA + asc * 1.8;                   // 平台终点
    // 踏步
    for (let j = 0; j < NSTEP; j++) {
      const topY = (j + 1) * RISE;
      const ca = cBot + asc * (j * TREAD), cb = cBot + asc * ((j + 1) * TREAD);
      const s0 = Math.min(ca, cb), s1 = Math.max(ca, cb);
      const sc = put(s0, s1, lat0, lat1, 0, topY, MAT.step, true);
      // v2.8：踏步在 map.colliders 里保留（NPC floorHeight / 拾取判定照旧），但 Rapier 角色胶囊不直接爬 0.374m 台阶
      //（胶囊底是半径 0.34m 的半球，单帧位移不足一个半径时 autostep 会反复失败）——
      // 改由下面一条「隐形斜坡碰撞板」负责真实物理行走，视觉上仍是 22 级踏步。
      if (sc) sc.noRapier = true;
      if (alongZ) vbox((lat0 + lat1) / 2, topY + 0.01, s0 + 0.07, W1 - W0 - 0.5, 0.02, 0.14, MAT.stepEdge);
      else vbox(s0 + 0.07, topY + 0.01, (lat0 + lat1) / 2, 0.14, 0.02, W1 - W0 - 0.5, MAT.stepEdge);
      st.steps++;
    }
    // ── 隐形斜坡碰撞板（仅物理引擎用 · 顶面沿踏步前缘鼻线 0 → 8.6m · 坡度 29.2° · 宽 2.12m）
    {
      const run = NSTEP * TREAD;
      const L = Math.hypot(run, DY), th = Math.atan2(DY, run), cT = Math.cos(th), sT = Math.sin(th);
      const T2 = 0.42, hw = 1.06;
      const lat = side * (W0 + 0.26 + 1.1);                 // 梯井净宽中心（4.86..7.06 → 5.96）
      const sMid = cBot + asc * run / 2 + asc * sT * T2 / 2;
      const yMid = DY / 2 - cT * T2 / 2;
      m.rampCols = m.rampCols || [];
      let rp;
      if (alongZ) {
        const phi = -th * asc;                             // 绕 X 轴：局部 +z → 上坡方向
        rp = { x: lat, y: yMid, z: sMid, hx: hw, hy: T2 / 2, hz: L / 2, qx: Math.sin(phi / 2), qy: 0, qz: 0, qw: Math.cos(phi / 2) };
      } else {
        const psi = asc > 0 ? th : Math.PI - th;           // 绕 Z 轴：局部 +x → 上坡方向
        rp = { x: sMid, y: yMid, z: lat, hx: L / 2, hy: T2 / 2, hz: hw, qx: 0, qy: 0, qz: Math.sin(psi / 2), qw: Math.cos(psi / 2) };
      }
      m.rampCols.push(rp);
      // v3.8：登记楼梯声效区（金属/混凝土楼梯脚步 + 混响切换）
      m.stairZones = m.stairZones || [];
      if (alongZ) m.stairZones.push({ x0: lat0 - 0.2, x1: lat1 + 0.2, z0: Math.min(cBot, landB) - 0.3, z1: Math.max(cBot, landB) + 0.3, y0: -0.2, y1: DY + 1.6 });
      else m.stairZones.push({ x0: Math.min(cBot, landB) - 0.3, x1: Math.max(cBot, landB) + 0.3, z0: lat0 - 0.2, z1: lat1 + 0.2, y0: -0.2, y1: DY + 1.6 });
    }
    // 顶部平台（实心墩 0..DY）
    const la = Math.min(landA, landB) - 0.05, lb = Math.max(landA, landB);
    put(la, lb, lat0, lat1, 0, DY, MAT.slab, true);
    if (alongZ) deckPlane(lat0, la, lat1, lb, DY + 0.015, true); else deckPlane(la, lat0, lb, lat1, DY + 0.015, false);
    // 外侧井壁（全长 0..DY+RAIL_H）
    const wa = Math.min(cBot - 0.1, landB + asc * 0.1), wb = Math.max(cBot - 0.1, landB + asc * 0.1);
    put(wa, wb, lOut0, lOut1, 0, DY + RAIL_H, MAT.wall, true);
    // 靠桥内壁：两段（踏步段一段 + 平台尽头端墙一段），平台开口连通桥面（此段桥护栏已在 GAPS 中留口）
    const ia = Math.min(cBot - 0.1, landA), ib = Math.max(cBot - 0.1, landA);
    put(ia, ib, lIn0, lIn1, 0, DY + RAIL_H, MAT.wall, true);
    // 平台尽头端墙（封口，防跌落）
    const ea = Math.min(landB, landB + asc * 0.24), eb = Math.max(landB, landB + asc * 0.24);
    put(ea, eb, lat0, lat1, 0, DY + RAIL_H, MAT.wall, true);
    // 楼梯入口指示牌（门楣横梁 + 朝向楼梯来向的灯箱牌）
    const midLat = (lIn0 + lOut1) / 2;
    if (alongZ) {
      vbox(midLat, 3.42, cBot - asc * 0.1, W1 - W0 - 0.1, 0.2, 0.2, MAT.pole);
    } else {
      vbox(cBot - asc * 0.1, 3.42, midLat, 0.2, 0.2, W1 - W0 - 0.1, MAT.pole);
    }
    const sg = m._signPlane('高架快速路', '#3ee6ff', 3.0, 0.72, '人行楼梯 ↑ STAIRS', false);
    if (alongZ) { sg.position.set(midLat, 2.9, cBot - asc * 0.14); sg.rotation.y = asc > 0 ? Math.PI : 0; }
    else { sg.position.set(cBot - asc * 0.14, 2.9, midLat); sg.rotation.y = asc > 0 ? -Math.PI / 2 : Math.PI / 2; }
    g.add(sg);
    st.stairs++;
  };
  buildStair('NS', +1, 112, +1);      // NS 东侧 · 南段（上到 z≈127.4..129.2）
  buildStair('NS', +1, -112, -1);     // NS 东侧 · 北段
  buildStair('NS', -1, -112, -1);     // NS 西侧 · 北段（上到 z≈-127.4..-129.2；避开北臂匝道 −280..−178）
  buildStair('NS', -1, 238, +1);      // NS 西侧 · 南段
  buildStair('EW', -1, 112, +1);      // EW 北侧 · 东段
  buildStair('EW', +1, -112, -1);     // EW 南侧 · 西段
  buildStair('EW', +1, 238, +1);      // EW 南侧 · 东段
  buildStair('EW', -1, -238, -1);     // EW 北侧 · 西段
  // 楼梯平台正对的桥护栏缺口（在 GAPS 中已预留；此处给楼梯内壁留出与桥面同高的连通口已由平台覆盖）

  /* ───────────── ⑥ 桥面路灯（24 盏 · 纯视觉：灯杆 + 挑臂 + 发光灯头） ───────────── */
  const lampPost = (x, z, dirX, dirZ) => {
    cyl(x, z, 0.07, 0.10, 6.2, DY + 3.1, MAT.pole, 10);
    const armLen = 1.9;
    const bx = x + dirX * armLen / 2, bz = z + dirZ * armLen / 2;
    vbox(bx, DY + 6.15, bz, dirX ? armLen : 0.1, 0.1, dirZ ? armLen : 0.1, MAT.pole);
    const hx = x + dirX * armLen, hz = z + dirZ * armLen;
    const head = new THREE.Mesh(new THREE.BoxGeometry(dirX ? 0.7 : 0.34, 0.12, dirZ ? 0.7 : 0.34), MAT.glow);
    head.position.set(hx, DY + 6.05, hz); g.add(head);
    st.lamps++;
  };
  for (let k = 0; k < 12; k++) {
    const z = -264 + k * 48, s = (k % 2 === 0) ? -1 : 1;
    lampPost(s * (HW - 0.55), z, -s, 0);        // NS 臂两侧交替
    const x = -264 + k * 48, s2 = (k % 2 === 0) ? 1 : -1;
    lampPost(x, s2 * (HW - 0.55), 0, -s2);      // EW 臂两侧交替
  }

  /* ───────────── ⑦ 龙门架指示牌（2 座：NS 臂 z=−140、EW 臂 x=−140；跨在桥面上方，立柱落在中央分隔带两侧） ───────────── */
  const gantry = (axis, pos) => {
    const Hh = 6.0;
    if (axis === 'z') {
      for (const s of [-1, 1]) { vbox(s * (HW - 0.55), DY + Hh / 2, pos, 0.22, Hh, 0.22, MAT.pole); }
      vbox(0, DY + Hh, pos, HW * 2 - 0.6, 0.22, 0.22, MAT.pole);
      const sg = m._signPlane('高架快速路 · ELEVATED EXPWY', '#3ee6ff', 6.4, 1.15, '北 ↑ 临空经济区 / 南 ↓ 南湾滨海 · 限速 60', true);
      sg.position.set(0, DY + Hh - 0.95, pos + 0.14); g.add(sg);
    } else {
      for (const s of [-1, 1]) { vbox(pos, DY + Hh / 2, s * (HW - 0.55), 0.22, Hh, 0.22, MAT.pole); }
      vbox(pos, DY + Hh, 0, 0.22, 0.22, HW * 2 - 0.6, MAT.pole);
      const sg = m._signPlane('高架快速路 · ELEVATED EXPWY', '#3ee6ff', 6.4, 1.15, '东 → 东岸金融新城 / 西 ← 奥体新城 · 限速 60', true);
      sg.position.set(pos + 0.14, DY + Hh - 0.95, 0); sg.rotation.y = Math.PI / 2; g.add(sg);
    }
  };
  gantry('z', -140); gantry('x', -140);

  /* ───────────── ⑧ 桥面内容：搜刮点 / NPC / 行人 / 可驾驶载具 ───────────── */
  const lootOnDeck = (id, kind, x, z) => { m.lootSpots.push({ id, kind, x, z, y: DY, yaw: 0 }); st.loot++; };
  lootOnDeck('el_tool1', 'toolbox', -3.1, -86);
  lootOnDeck('el_tool2', 'toolbox', 3.1, 86);
  lootOnDeck('el_med1', 'medcab', 86, 3.1);
  lootOnDeck('el_draw1', 'drawer', -86, -3.1);

  const npcOnDeck = (x, z, yaw, name) => { m.npcSpots.push({ x, z, yaw, kind: 'stand', y: DY, roleName: name }); st.npc++; };
  npcOnDeck(-3.2, -58, 0.3, '高架养护工');
  npcOnDeck(3.4, 54, Math.PI, '高架养护工');
  npcOnDeck(-3.2, 184, 1.1, '高架养护工');
  npcOnDeck(3.2, -196, -1.2, '高架交警');
  npcOnDeck(58, 3.3, Math.PI / 2, '高架养护工');
  npcOnDeck(-52, -3.4, -Math.PI / 2, '高架交警');

  const WP = (m._expWalkPaths = m._expWalkPaths || []);
  WP.push({ name: '高架桥西侧人行道', y: DY, roleName: '高架养护工', pts: [[-3.2, -294], [-3.2, -150], [-3.2, 0], [-3.2, 150], [-3.2, 294]] });
  WP.push({ name: '高架桥东侧人行道', y: DY, roleName: '高架养护工', pts: [[3.2, 294], [3.2, 150], [3.2, 0], [3.2, -150], [3.2, -294]] });
  WP.push({ name: '高架桥北侧人行道', y: DY, roleName: '高架交警', pts: [[-294, -3.2], [-150, -3.2], [0, -3.2], [150, -3.2], [294, -3.2]] });
  WP.push({ name: '高架桥南侧人行道', y: DY, roleName: '高架养护工', pts: [[294, 3.2], [150, 3.2], [0, 3.2], [-150, 3.2], [-294, 3.2]] });
  st.walkPaths += 4;

  // 桥面可驾驶载具（y 字段 = 起落基准高度；vehicles.js 已支持）
  m.vehicleSpawns.push({ id: 'el_suv_a', kind: 'suv', x: -2.15, z: -150, yaw: 0, y: DY });
  m.vehicleSpawns.push({ id: 'el_taxi_a', kind: 'taxi', x: 2.15, z: 150, yaw: Math.PI, y: DY });
  st.vehicles += 2;

  st.colliders = m.colliders.length - c0;
  st.loot = m.lootSpots.length - l0;
  st.npc = m.npcSpots.length - n0;
  st.vehicles = m.vehicleSpawns.length - v0;
  m.elevatedStats = st;
  return st;
}