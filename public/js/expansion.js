// ═══════════════════════════════════════════════════════════════════════════
// v2.7：外环新城区（「千米大都会」扩城）—— 在旧外环（±300）之外、三环高速（±420）内外再建一整圈城区
//   · 三环高速（±420 · 宽 14m） + 四条放射高速延长段（±306 → ±413） + 东岸金融大道（x=362）
//   · 北 · 临空经济区「国际航空港」：航站楼 T1 / 空管塔台 / 航空货运站 / 机库 02 / 航空物流仓库 / 机场宾馆 / 客机 / 油库 / 停车场
//   · 东 · 东岸金融新城（CBD）：环球金融中心 72m / 东岸证券交易所 / 东岸国际银行（金库）/ 星辰大酒店 / 东岸购物中心 /
//        东岸会展中心 / 科创中心 / 保险大厦 / 两栋金融公寓 / 东岸数码城 / 东岸公寓 C·D / 电视塔 84m / 金融广场喷泉
//   · 南 · 南湾滨海度假区：南湾海景酒店 / 海景别墅 ×3 / 冲浪用品店 / 海鲜餐厅 / 滨海便利店 / 南湾海洋馆 /
//        摩天轮 / 灯塔 / 木栈桥 ×2 / 游艇 / 沙滩排球场 / 沙滩伞躺椅
//   · 西 · 奥体新城：奥体中心体育场（4.6 万人椭圆碗）/ 奥体体育馆 / 游泳馆 / 媒体中心 / 运动员公寓 / 全民健身中心 /
//        体育用品商城 / 奥林匹克火炬广场
//   · 四角：NE 风力发电场 + 储能站 / SE 渔人码头（海鲜市场 + 灯塔 + 栈桥）/ SW 生态湿地公园（科普馆 + 观鸟塔）/
//        NW 旧采石场（办公楼 + 传送带 + 矿车）
//   · 新增 4 块空地（按 V 搭建掩体）、新城区行人路线、可驾驶载具、路网节点（三环 + 金融大道）
// 由 districts.js 在 roadNet 建好之后、区域归属之前调用：buildExpansion(m, helpers)
// ═══════════════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { LEGACY_SHOP } from './shop_theme.js';   // v4.1：南湾各店独立招牌/内饰主题

export function buildExpansion(m, H) {
  const { g, T, rnd, matS, box, cyl, cone, ball, plane, pad, road, block, EB, L, N, tree, rock, bench, lamp, crate, tank, fireTruck } = H;
  const st = { eb: 0, loot: 0, npc: 0, vehicles: 0, staticCars: 0, lots: 0, walkPaths: 0, roadNodes: 0, landmarks: 0 };
  const WP = (m._expWalkPaths = []);   // v2.7：新城区行人路线先暂存（旧的 districts 稍后会整体重置 m.walkPaths，届时再并入）
  const lootBefore = m.lootSpots.length, npcBefore = m.npcSpots.length, vehBefore = m.vehicleSpawns.length, carBefore = m.staticCars.length;

  /* ═════════════ 通用小工具 ═════════════ */
  const P = (type, x, z, o = {}) => ({ type, x, z, ...o });
  const sign = (text, accent, w, h, sub, x, y, z, ry = 0) => { const s = m._signPlane(text, accent, w, h, sub, true); s.position.set(x, y, z); s.rotation.y = ry; g.add(s); return s; };
  const scatter = (x, z, n, kind) => {
    const p = (id, k, dx, dz, yaw = 0) => L(id, k, x + dx, z + dz, yaw, 0.15, kind);
    return p;
  };

  /* ═════════════ ① 路网：三环 + 放射高速延长段 + 金融大道 ═════════════ */
  road(-427, -427, 427, -413); road(-427, 413, 427, 427);      // 三环北 / 南（宽 14m）
  road(-427, -413, -413, 413); road(413, -413, 427, 413);      // 三环西 / 东
  road(-7, -413, 7, -306); road(-7, 306, 7, 413);              // 南北放射高速延长段
  road(-413, -7, -306, 7); road(306, -7, 413, 7);              // 东西放射高速延长段
  road(356, -413, 368, 413);                                   // 东岸金融大道（CBD 中轴 · 宽 12m）
  // 三环路灯
  for (let t = -360; t <= 360; t += 60) { lamp(t, -410.8, 0); lamp(t, 410.8, Math.PI); lamp(-410.8, t, Math.PI / 2); lamp(410.8, t, -Math.PI / 2); }
  for (let t = -320; t <= 320; t += 64) { lamp(353.6, t, Math.PI / 2); lamp(370.4, t + 32, -Math.PI / 2); }

  /* ═════════════ 地标小模型 ═════════════ */
  // 客机（停机坪静态展示机，机头朝 +z）
  function airliner(cx, cz, ry = 0) {
    const grp = new THREE.Group(); grp.position.set(cx, 0, cz); grp.rotation.y = ry; g.add(grp);
    const body = matS(0xe9edf2, { rough: 0.35, metal: 0.35 }), stripe = matS(0x2b6bb5, { rough: 0.45, metal: 0.2 });
    const dk = matS(0x23272d, { rough: 0.5, metal: 0.45 }), glass = matS(0x10202c, { rough: 0.15, metal: 0.5, emissive: 0x1d4a6a, ei: 0.5 });
    const add = (geo, mat, x, y, z, rx = 0, ry2 = 0, rz = 0) => { const mm = new THREE.Mesh(geo, mat); mm.position.set(x, y, z); mm.rotation.set(rx, ry2, rz); mm.castShadow = true; mm.receiveShadow = true; grp.add(mm); return mm; };
    add(new THREE.CylinderGeometry(2.35, 2.35, 27, 18), body, 0, 3.1, -1.0, Math.PI / 2, 0, 0);           // 机身
    add(new THREE.SphereGeometry(2.35, 18, 12), body, 0, 3.1, 12.3).scale.set(1, 1, 1.85);               // 机头
    add(new THREE.SphereGeometry(1.95, 14, 10), body, 0, 3.65, -15.2).scale.set(0.82, 0.82, 2.3);        // 尾锥
    add(new THREE.BoxGeometry(4.76, 0.4, 25), stripe, 0, 2.65, -1.0);                                     // 蓝腰线
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.42, 22), glass, sx * 2.37, 3.7, 0.2);     // 舷窗带
    add(new THREE.SphereGeometry(0.9, 12, 8), glass, 0, 3.65, 14.05).scale.set(1.55, 0.62, 0.8);         // 驾驶舱风挡
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(17.5, 0.42, 6.0), body, sx * 8.6, 2.95, 0.4, 0, sx * 0.24, 0);            // 主翼
      add(new THREE.CylinderGeometry(0.95, 0.95, 3.8, 14), dk, sx * 7.4, 2.15, 1.5, Math.PI / 2, 0, 0);  // 发动机
      add(new THREE.BoxGeometry(6.4, 0.3, 2.6), body, sx * 3.3, 4.15, -15.4, 0, sx * 0.34, 0);             // 平尾
      add(new THREE.CylinderGeometry(0.2, 0.2, 2.2, 8), dk, sx * 2.4, 1.1, -1.5);                         // 主起落架
    }
    add(new THREE.BoxGeometry(0.42, 6.0, 3.8), stripe, 0, 6.6, -15.6);                                     // 垂尾
    add(new THREE.CylinderGeometry(0.16, 0.16, 1.8, 8), dk, 0, 0.95, 10.5);                                // 前起落架
    m.addBox(cx - 2.6, 0, cz - 16.2, cx + 2.6, 6.0, cz + 15.0, 'metal');
  }
  // 空管塔台
  function controlTower(x, z) {
    // v2.8：塔台底部大厅改为可进入建筑（空管值班大厅：柜台 / 管制席 / 搜刮 / 空管员 NPC）
    EB({
      x0: x - 4.75, z0: z - 4.75, x1: x + 4.75, z1: z + 4.75, h: 6.6, name: '空管塔台', sub: 'ATC TOWER · 空管值班大厅', accent: '#3ee6ff', facade: 0xaab2ba,
      doorSide: 'south', floorColor: 0x404854,
      props: [
        { type: 'counter', x, z: z - 2.8, w: 4.2, d: 1.0, color: 0x2c3640, top: 0x9fd8ff },
        { type: 'desk', x: x - 2.7, z: z + 1.0, w: 1.8, d: 0.85 }, { type: 'desk', x: x + 2.7, z: z + 1.0, w: 1.8, d: 0.85 },
        { type: 'plant', x: x - 2.7, z: z + 3.55 }, { type: 'plant', x: x + 2.7, z: z + 3.55 },
      ],
      roof: { props: [{ type: 'ac', x: x - 2.4, z: z + 2.8, w: 1.8, d: 1.4 }, { type: 'ac', x: x + 2.4, z: z + 2.8, w: 1.8, d: 1.4 }] },
    });
    L('atc_file1', 'filecab', x - 3.5, z - 3.5, 0, 0.15); L('atc_draw1', 'drawer', x + 3.5, z - 3.5, Math.PI / 2, 0.15);
    L('atc_safe1', 'safe', x + 3.3, z + 2.6, 0, 0.15);
    m.npcSpots.push({ x, z: z - 3.75, yaw: 0, kind: 'stand', y: 0.15, roleName: '空管员' });
    m.npcSpots.push({ x: x - 2.7, z: z + 1.0, yaw: -Math.PI / 2, kind: 'stand', y: 0.15, roleName: '见习管制员' });
    m.npcSpots.push({ x: x + 2.4, z: z + 2.8, yaw: Math.PI, kind: 'stand', y: 0.15, roleName: '航空爱好者' });
    // 塔身（从大厅屋顶 6.6m 起）：玻璃管制室 + 顶帽 + 天线
    cyl(x, z, 2.5, 2.0, 21, 6.6 + 10.5, matS(0xcfd6dd, { rough: 0.6 }), 16);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 3.3, 3.6, 18, 1, true), matS(0x1b3b52, { rough: 0.2, metal: 0.5, emissive: 0x2a6f9a, ei: 0.8 }));
    cab.position.set(x, 29.4, z); g.add(cab);
    cyl(x, z, 4.95, 4.95, 0.5, 31.4, matS(0x3a4048, { metal: 0.6, rough: 0.5 }), 18);
    cone(x, z, 4.4, 1.2, 32.3, matS(0x2e3338, { metal: 0.5, rough: 0.5 }), 18);
    cyl(x, z, 0.1, 0.14, 8, 36.8, matS(0x9aa2ac, { metal: 0.6, rough: 0.45 }), 6);
    ball(x, 41.0, z, 0.24, matS(0xff3d5a, { emissive: 0xff2040, ei: 2.0 }));
    m.addBox(x - 2.6, 6.6, z - 2.6, x + 2.6, 27.6, z + 2.6, 'metal');
    m.addBox(x - 4.6, 27.6, z - 4.6, x + 4.6, 32.4, z + 4.6, 'metal');
  }
  // 摩天轮
  function ferrisWheel(x, z, R = 22, hubY = 27) {
    const steel = matS(0xdfe4ea, { metal: 0.55, rough: 0.4 }), dark = matS(0x2f3640, { metal: 0.5, rough: 0.5 });
    const cols = [0xd94a5a, 0x3aa0d9, 0xe8b93a, 0x4bbf7a, 0x9a6ad9, 0xe07a3a];
    box(x, 0.4, z, 12, 0.8, 8.5, matS(0x8a8f96, { rough: 0.9 })); m.addBox(x - 6, 0, z - 4.25, x + 6, 0.8, z + 4.25, 'concrete');
    const wheel = new THREE.Group(); wheel.position.set(x, hubY, z); g.add(wheel);
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.42, 8, 44), steel));
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(R * 0.82, 0.22, 8, 40), steel));
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, cx2 = Math.cos(a) * R, cy2 = Math.sin(a) * R;
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, R, 6), steel); sp.position.set(cx2 / 2, cy2 / 2, 0); sp.rotation.z = a + Math.PI / 2; wheel.add(sp);
      const gb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.0, 2.2), matS(cols[i % 6], { rough: 0.6, metal: 0.2 })); gb.position.set(cx2, cy2 - 1.5, 0); gb.castShadow = true; wheel.add(gb);
      const gr = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 2.4), dark); gr.position.set(cx2, cy2 - 0.45, 0); wheel.add(gr);
      const lt = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), matS(0xfff2b0, { emissive: 0xffe066, ei: 2.0 })); lt.position.set(cx2, cy2 + 0.5, 1.1); wheel.add(lt);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 1.6, 16), dark); hub.rotation.x = Math.PI / 2; wheel.add(hub);
    const legL = Math.hypot(R * 0.48, hubY - 0.8);
    for (const sz of [-2.4, 2.4]) for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, legL, 0.55), steel);
      leg.position.set(x + sx * R * 0.24, (hubY + 0.8) / 2, z + sz); leg.rotation.z = sx * Math.atan2(R * 0.48, hubY - 0.8); leg.castShadow = true; g.add(leg);
    }
    m.addBox(x - 1.8, 0, z - 3.2, x + 1.8, 3.0, z + 3.2, 'metal');
  }
  // 灯塔
  function lighthouse(x, z) {
    const white = matS(0xe9e4d8, { rough: 0.8 }), red = matS(0xb8362b, { rough: 0.75 });
    cyl(x, z, 4.2, 4.6, 2.4, 1.2, matS(0x8a8d90, { rough: 0.95 }), 20);
    m.addBox(x - 4.5, 0, z - 4.5, x + 4.5, 2.4, z + 4.5, 'concrete');
    cyl(x, z, 3.2, 2.3, 19, 2.4 + 9.5, white, 20);
    for (const [yy, hh] of [[7.0, 2.2], [13.2, 2.2], [19.0, 1.6]]) cyl(x, z, 3.08 - (yy - 2.4) * 0.045, 2.95 - (yy - 2.4) * 0.045, hh, yy, red, 20);
    cyl(x, z, 3.7, 3.7, 0.4, 22.2, matS(0x3a4048, { metal: 0.6 }), 20);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.08, 6, 24), matS(0x3a4048, { metal: 0.6 })); ring.rotation.x = Math.PI / 2; ring.position.set(x, 23.3, z); g.add(ring);
    cyl(x, z, 2.0, 2.0, 2.6, 23.9, matS(0xfff3c0, { emissive: 0xffe28a, ei: 1.4, rough: 0.3 }), 16);
    cone(x, z, 2.7, 1.8, 26.2, red, 16);
    cyl(x, z, 0.08, 0.08, 1.6, 28.0, matS(0x3a4048, { metal: 0.6 }), 6);
    m.addBox(x - 3.3, 0, z - 3.3, x + 3.3, 24, z + 3.3, 'concrete');
  }
  // 风力发电机
  function windTurbine(x, z, Ht = 46) {
    const wm = matS(0xe4e8ec, { rough: 0.5, metal: 0.3 });
    cyl(x, z, 0.95, 1.5, Ht, Ht / 2, wm, 16);
    box(x, Ht + 1.1, z, 2.2, 2.2, 5.2, matS(0xd6dbe0, { rough: 0.5, metal: 0.3 }));
    ball(x, Ht + 1.1, z + 3.0, 1.15, wm);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + 0.4;
      const bl = new THREE.Mesh(new THREE.BoxGeometry(1.15, 16, 0.3), wm);
      bl.position.set(x + Math.sin(a) * 8.4, Ht + 1.1 + Math.cos(a) * 8.4, z + 3.3); bl.rotation.z = -a; bl.castShadow = true; g.add(bl);
    }
    m.addBox(x - 1.7, 0, z - 1.7, x + 1.7, 6, z + 1.7, 'metal');
  }
  // 奥体中心体育场（椭圆碗）
  function stadium(x, z, rx = 46, rz = 40) {
    const wallTex = m._facadeTexture(0x9aa3ad, 22, 5, 0.1, true);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 19, 44, 1, true), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92, metalness: 0.05 }));
    wall.scale.set(rx, 1, rz); wall.position.set(x, 9.5, z); wall.castShadow = true; wall.receiveShadow = true; g.add(wall);
    const roofRing = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.01, 2.2, 44, 1, true), matS(0xdfe3e8, { rough: 0.6, metal: 0.2 }));
    roofRing.scale.set(rx, 1, rz); roofRing.position.set(x, 20.1, z); g.add(roofRing);
    const roofRing2 = new THREE.Mesh(new THREE.CylinderGeometry(0.99, 1.05, 0.45, 44, 1, true), matS(0x3a4048, { rough: 0.6, metal: 0.3 }));
    roofRing2.scale.set(rx, 1, rz); roofRing2.position.set(x, 19.0, z); g.add(roofRing2);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.8, 16, 44, 1, true), new THREE.MeshStandardMaterial({ color: 0x6d7480, roughness: 0.9, side: THREE.BackSide }));
    bowl.scale.set(rx, 1, rz); bowl.position.set(x, 8, z); g.add(bowl);
    /* v4.2：体育场屋顶结构 2.0 —— 径向钢桁架 + 倾斜雨棚板 + 内环张弦梁 + 场灯带（不再是一圈光板圆筒）*/
    {
      const NSEG = 36, gSteel = [], gPanel = [], gLamp = [];
      const R0x = rx * 1.045, R0z = rz * 1.045;          // 外檐口
      const R1x = rx * 0.73, R1z = rz * 0.73;            // 内环开口
      const pushG = (arr, geo, px, py, pz, rx2, ry2, rz2) => {
        const gg = geo.clone();
        gg.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx2, ry2, rz2, 'YXZ')));
        gg.translate(px, py, pz); arr.push(gg); geo.dispose();
      };
      for (let i = 0; i < NSEG; i++) {
        const a = i / NSEG * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const ox = x + ca * R0x, oz = z + sa * R0z;
        const ix = x + ca * R1x, iz = z + sa * R1z;
        // 径向箱梁（从外檐 20.6 斜升到内环 24.4）
        const dx = ix - ox, dy = 3.8, dz = iz - oz;
        const len = Math.hypot(dx, dy, dz);
        const yaw = Math.atan2(dx, dz);
        const pitchA = -Math.atan2(dy, Math.hypot(dx, dz));
        const bGeo = new THREE.BoxGeometry(0.34, 0.5, len);
        const gg = bGeo.clone();
        gg.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitchA, yaw, 0, 'YXZ')));
        gg.translate((ox + ix) / 2, (20.6 + 24.4) / 2, (oz + iz) / 2);
        gSteel.push(gg); bGeo.dispose();
        // 斜向腹杆（V 字支撑）
        for (const k of [0.18, 0.52]) {
          const bx = ox + dx * k, bz = oz + dz * k, by = 20.6 + dy * k;
          pushG(gSteel, new THREE.BoxGeometry(0.18, 0.34, 0.18), bx, by - 0.55, bz, 0, yaw, 0);
          pushG(gSteel, new THREE.BoxGeometry(0.16, 0.95, 0.16), bx, by - 0.45, bz, 0.6, yaw, 0);
        }
        // 雨棚板（外圈 1.035R → 0.84R，略内倾，深灰蓝）
        const mx = x + ca * rx * 0.935, mz = z + sa * rz * 0.935;
        const segW = (2 * Math.PI * ((R0x + R1x) / 2)) / NSEG * 0.97;
        const cGeo = new THREE.BoxGeometry(segW, 0.14, Math.hypot(R0x - R1x, R0z - R1z) * 0.62);
        pushG(gPanel, cGeo, x + ca * ((R0x + R1x) / 2) * 1.02, 21.55, z + sa * ((R0z + R1z) / 2) * 1.02, -0.2, yaw, 0);
        void mx; void mz;
        // 场灯带（内环下沿，朝场内，每 3 段一条）
        if (i % 3 === 0) {
          const lx = x + ca * R1x * 0.99, lz = z + sa * R1z * 0.99;
          pushG(gLamp, new THREE.BoxGeometry(3.4, 0.3, 0.42), lx, 24.05, lz, 0.5, yaw, 0);
        }
      }
      // 内环闭合圈梁（上下两道）
      for (const [ry2, ry, rad] of [[24.45, 24.45, 1.0], [23.1, 23.1, 0.96]]) {
        const ring = new THREE.TorusGeometry(1, 0.055, 8, 64);
        const gg = ring.clone(); gg.rotateX(Math.PI / 2); gg.scale(R1x * rad, 1.2, R1z * rad); gg.translate(x, ry2, z); gSteel.push(gg); ring.dispose();
        void ry;
      }
      // 外檐口压顶环 + 支柱（每 3 段一根）
      const outerRing = new THREE.TorusGeometry(1, 0.11, 8, 64);
      { const gg = outerRing.clone(); gg.rotateX(Math.PI / 2); gg.scale(R0x, 1.4, R0z); gg.translate(x, 20.75, z); gSteel.push(gg); outerRing.dispose(); }
      for (let i = 0; i < NSEG; i += 3) {
        const a = i / NSEG * Math.PI * 2;
        pushG(gSteel, new THREE.CylinderGeometry(0.22, 0.3, 2.2, 8), x + Math.cos(a) * R0x * 0.985, 19.7, z + Math.sin(a) * R0z * 0.985, 0, 0, 0);
      }
      const addMerged = (arr, mat) => {
        if (!arr.length) return;
        const merged = BufferGeometryUtils.mergeGeometries(arr, false);
        arr.forEach(q => q.dispose());
        if (!merged) return;
        const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = false; mesh.receiveShadow = false; g.add(mesh);
      };
      addMerged(gSteel, matS(0xb8c1cb, { rough: 0.42, metal: 0.7 }));
      addMerged(gPanel, matS(0x3d4855, { rough: 0.55, metal: 0.35 }));
      addMerged(gLamp, matS(0xfff3d0, { emissive: 0xffe6a8, ei: 1.4, rough: 0.3 }));
    }
    const pitch = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshStandardMaterial({ color: 0x2f7a3f, roughness: 1 }));
    pitch.rotation.x = -Math.PI / 2; pitch.scale.set(rx * 0.62, rz * 0.55, 1); pitch.position.set(x, 0.55, z); g.add(pitch);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const fx = x + sx * rx * 0.82, fz = z + sz * rz * 0.82;
      cyl(fx, fz, 0.3, 0.45, 40, 20, matS(0x8a929c, { metal: 0.6, rough: 0.45 }), 8);
      box(fx - sx * 0.9, 40.6, fz - sz * 0.9, 4.8, 2.4, 0.5, matS(0xfff2cc, { emissive: 0xffe2a0, ei: 1.2 }));
      m.addBox(fx - 0.5, 0, fz - 0.5, fx + 0.5, 40, fz + 0.5, 'metal');
    }
    m.addBox(x - rx * 0.98, 0, z - rz * 0.5, x + rx * 0.98, 14, z + rz * 0.5, 'concrete');
    m.addBox(x - rx * 0.8, 0, z - rz * 0.88, x + rx * 0.8, 14, z + rz * 0.88, 'concrete');
    m.addBox(x - rx * 0.45, 0, z - rz * 0.98, x + rx * 0.45, 14, z + rz * 0.98, 'concrete');
  }
  // 东岸电视塔
  function tvTower(x, z) {
    // v2.8：电视塔基座改为可进入的「观光大厅」（售票 / 讲解 / 搜刮 / NPC）
    EB({
      x0: x - 6, z0: z - 6, x1: x + 6, z1: z + 6, h: 9.4, name: '东岸电视塔', sub: 'TV TOWER · 观光大厅', accent: '#3ee6ff', facade: 0xa2aab4,
      doorSide: 'west', floorColor: 0x3c444e,
      props: [
        { type: 'counter', x: x + 4.2, z, w: 4.4, d: 1.0, rot: Math.PI / 2, color: 0x2c3640, top: 0x8fd0e8 },
        { type: 'shelf', x: x - 2.4, z: z - 3.8, w: 1.0, d: 2.6, h: 2.05, rot: 0 }, { type: 'shelf', x: x - 2.4, z: z + 3.8, w: 1.0, d: 2.6, h: 2.05, rot: 0 },
        { type: 'plant', x: x - 5.15, z: z - 2.7 }, { type: 'plant', x: x - 5.15, z: z + 2.7 },
      ],
      roof: { props: [{ type: 'ac', x: x - 3.4, z: z - 3.4, w: 2.0, d: 1.6 }, { type: 'ac', x: x + 3.4, z: z - 3.4, w: 2.0, d: 1.6 }], antenna: [x, z - 3.4] },
    });
    L('tvt_file1', 'filecab', x + 4.4, z - 4.6, 0, 0.15); L('tvt_tool1', 'toolbox', x + 4.4, z + 4.6, 0, 0.15); L('tvt_safe1', 'safe', x - 4.4, z - 4.6, 0, 0.15);
    m.npcSpots.push({ x: x + 5.0, z, yaw: Math.PI / 2, kind: 'stand', y: 0.15, roleName: '电视塔讲解员' });
    m.npcSpots.push({ x: x - 1.6, z: z - 2.8, yaw: Math.PI / 2, kind: 'stand', y: 0.15, roleName: '游客' });
    m.npcSpots.push({ x: x - 1.2, z: z + 2.9, yaw: Math.PI / 2, kind: 'stand', y: 0.15, roleName: '拍照的游客' });
    // 塔身（从观光大厅屋顶 9.4m 起）
    cyl(x, z, 7.1, 7.4, 1.1, 9.4 + 0.55, m._std(T.concrete, 2, { color: 0x9aa2aa, roughness: 0.92 }), 24);
    cyl(x, z, 2.3, 1.3, 58, 9.4 + 29, matS(0xd9dee3, { rough: 0.5, metal: 0.25 }), 18);
    cyl(x, z, 6.2, 5.4, 4.2, 44, matS(0x1f242b, { rough: 0.3, metal: 0.4 }), 24);
    cyl(x, z, 6.45, 6.45, 0.5, 46.3, matS(0x3ee6ff, { emissive: 0x2bb8d8, ei: 1.5 }), 24);
    cyl(x, z, 4.8, 5.6, 1.0, 47.8, matS(0xdfe3e8, { rough: 0.6, metal: 0.2 }), 24);
    ball(x, 62, z, 3.4, matS(0xc8d0d8, { rough: 0.4, metal: 0.35 }));
    cyl(x, z, 0.16, 0.4, 18, 65 + 9, matS(0xb9c0c8, { metal: 0.6 }), 8);
    ball(x, 83.6, z, 0.35, matS(0xff3d5a, { emissive: 0xff2040, ei: 2.2 }));
    m.addBox(x - 2.6, 9.4, z - 2.6, x + 2.6, 67, z + 2.6, 'metal');
  }
  // 喷泉
  function fountain(x, z, r = 5) {
    cyl(x, z, r + 0.5, r + 0.6, 0.55, 0.28, matS(0x9a9c9e, { rough: 0.85 }), 26);
    const water = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshStandardMaterial({ color: 0x2f7fae, roughness: 0.1, metalness: 0.5, emissive: 0x0d3a55, ei: 0.4 }));
    water.rotation.x = -Math.PI / 2; water.position.set(x, 0.56, z); g.add(water);
    cyl(x, z, 0.35, 0.5, 1.8, 1.35, matS(0xbfc6cc, { rough: 0.5, metal: 0.3 }), 12);
    cone(x, z, 0.55, 2.6, 3.5, matS(0xbfe6ff, { emissive: 0x7fc8ff, ei: 1.2, rough: 0.2 }), 10);
    m.addBox(x - r - 0.5, 0, z - r - 0.5, x + r + 0.5, 0.7, z + r + 0.5, 'concrete');
  }
  // 游艇（漂在海面上）
  function boat(x, z, ry = 0, color = 0xe8ebee) {
    const grp = new THREE.Group(); grp.position.set(x, -0.75 + 0.25, z); grp.rotation.y = ry; g.add(grp);
    const add = (geo, mat, px, py, pz, rx = 0, ry2 = 0, rz = 0) => { const mm = new THREE.Mesh(geo, mat); mm.position.set(px, py, pz); mm.rotation.set(rx, ry2, rz); mm.castShadow = true; grp.add(mm); return mm; };
    add(new THREE.BoxGeometry(2.4, 0.9, 5.2), matS(color, { rough: 0.5 }), 0, 0.45, 0);
    add(new THREE.ConeGeometry(1.2, 1.8, 4), matS(color, { rough: 0.5 }), 0, 0.45, 3.1, Math.PI / 2, Math.PI / 4, 0);
    add(new THREE.BoxGeometry(1.7, 1.0, 2.0), matS(0xf2f4f7, { rough: 0.6 }), 0, 1.4, -0.4);
    add(new THREE.BoxGeometry(2.5, 0.12, 3.4), matS(0xc9a878, { rough: 0.8 }), 0, 0.95, 0.7);
    add(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), matS(0x9aa2ac, { metal: 0.6 }), 0, 3.0, -0.9);
  }
  // 木栈桥（从 z0 到 z1，宽 w）
  function pier(x, z0, z1, w = 3.6) {
    const deck = matS(0x8a6a44, { rough: 0.9 });
    box(x, 0.16, (z0 + z1) / 2, w, 0.32, z1 - z0, deck);
    m.addBox(x - w / 2, 0, z0, x + w / 2, 0.32, z1, 'wood');
    for (let zz = z0 + 2; zz < z1; zz += 5.5) for (const sx of [-1, 1]) {
      cyl(x + sx * (w / 2 - 0.15), zz, 0.13, 0.15, 1.3, 0.3, matS(0x5f4a30, { rough: 0.95 }), 6);
      box(x + sx * (w / 2 - 0.08), 0.8, zz, 0.09, 0.09, 5.2, matS(0x5f4a30, { rough: 0.95 }));
    }
  }
  // 木质观鸟塔
  function birdTower(x, z) {
    const wood = matS(0x6f5236, { rough: 0.92 });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(x + sx * 1.4, 5.5, z + sz * 1.4, 0.24, 11, 0.24, wood);
    box(x, 11.2, z, 4.2, 0.25, 4.2, wood);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(x + sx * 1.95, 11.9, z + sz * 1.95, 0.12, 1.2, 0.12, wood);
    box(x, 12.3, z - 2.0, 4.2, 0.1, 0.1, wood); box(x, 12.3, z + 2.0, 4.2, 0.1, 0.1, wood);
    box(x - 2.0, 12.3, z, 0.1, 0.1, 4.2, wood); box(x + 2.0, 12.3, z, 0.1, 0.1, 4.2, wood);
    cone(x, z, 3.4, 1.6, 13.6, matS(0x4a3a2a, { rough: 0.9 }), 4);
    m.addBox(x - 1.7, 0, z - 1.7, x + 1.7, 11, z + 1.7, 'wood');
  }
  // 沙滩伞 + 躺椅
  function beachSet(x, z, ry = 0, col = 0xff6a4a) {
    cyl(x, z, 0.05, 0.06, 2.5, 1.25, matS(0xd9dde2, { rough: 0.6 }), 6);
    cone(x, z, 1.9, 0.62, 2.62, matS(col, { rough: 0.85 }), 10);
    box(x + Math.cos(ry) * 1.5, 0.28, z + Math.sin(ry) * 1.5, 0.7, 0.14, 1.9, matS(0xe8e2d0, { rough: 0.9 }), ry);
    box(x + Math.cos(ry + 1.57) * 1.5, 0.28, z + Math.sin(ry + 1.57) * 1.5, 0.7, 0.14, 1.9, matS(0x8fd3ff, { rough: 0.9 }), ry);
  }

  /* ═════════════ ② 空地（按 V 搭建掩体）—— 与 districts.js 同款 ═════════════ */
  function addLot(L0) {
    const { x0, z0, x1, z1, name, region } = L0;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    pad(x0, z0, x1, z1, 0x8a7f6b, { y: 0.016 });
    const postM = matS(0x9b968c, { rough: 0.95 }), capM = matS(0xe0a422, { rough: 0.6 }), tapeM = matS(0xe8b52e, { rough: 0.7 }), woodM = matS(0x8a6c44, { rough: 0.9 });
    for (const [px, pz] of [[x0 - 0.24, z0 - 0.24], [x1 + 0.24, z0 - 0.24], [x0 - 0.24, z1 + 0.24], [x1 + 0.24, z1 + 0.24]]) {
      box(px, 1.05, pz, 0.34, 2.1, 0.34, postM); box(px, 2.17, pz, 0.46, 0.16, 0.46, capM);
    }
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      box(cx + sgn * w * 0.27, 0.55, z0 - 0.02, w * 0.4, 0.06, 0.05, tapeM); box(cx + sgn * w * 0.27, 0.55, z1 + 0.02, w * 0.4, 0.06, 0.05, tapeM);
      box(x0 - 0.02, 0.55, cz + sgn * d * 0.27, 0.05, 0.06, d * 0.4, tapeM); box(x1 + 0.02, 0.55, cz + sgn * d * 0.27, 0.05, 0.06, d * 0.4, tapeM);
    }
    for (const [zz, ry] of [[z0 - 0.2, Math.PI], [z1 + 0.2, 0]]) {
      const sg = m._signPlane(name, '#ffd27a', Math.min(w * 0.72, 7), 0.9, '空地 · 按 V 搭建掩体', true);
      sg.position.set(cx, 1.95, zz); sg.rotation.y = ry; g.add(sg);
      for (const dx of [-1.7, 1.7]) box(cx + dx, 1.2, zz, 0.08, 2.4, 0.08, matS(0x55595f, { metal: 0.4 }));
    }
    box(x0 + 1.0, 0.24, z0 + 0.9, 0.9, 0.18, 0.5, woodM, 0.3); box(x0 + 1.0, 0.42, z0 + 0.9, 0.8, 0.16, 0.45, woodM, -0.2);
    m.lootSpots.push({ id: `lot_${region}_mat`, kind: 'matpile', x: x1 - 1.5, z: z1 - 1.3, y: 0.15, yaw: 0.4, region });
    m.npcSpots.push({ x: x0 + 1.3, z: z1 - 1.1, yaw: 0.8, kind: 'stand', role: '', region });
    m.radarRects.push({ x0, z0, x1, z1, type: 'lot', accent: 'rgba(255,210,120,0.62)' });
    m.lots.push({ x0, x1, z0, z1, name, region });
    st.lots++;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ③ 北 · 临空经济区「国际航空港」（z ∈ [-413, -310]）
     ═══════════════════════════════════════════════════════════════════════ */
  {
    const RG = 'airport';
    const LQ = (id, kind, x, z, yaw = 0, y = 0.15) => L(id, kind, x, z, yaw, y, RG);
    const NQ = (x, z, yaw = 0, kind = 'stand', role) => N(x, z, yaw, kind, role);
    pad(-340, -413, 340, -310, 0x868a90);

    // 跑道 18/36（x -338..338 · z -411..-385 · 26m 宽）+ 跑道标线贴图
    const rwTex = m._canvasTex(2048, 128, (ctx, Wd, Hh) => {
      ctx.fillStyle = '#2b2e33'; ctx.fillRect(0, 0, Wd, Hh);
      for (let i = 0; i < 900; i++) { const v = 70 + (rnd() * 60 | 0); ctx.fillStyle = `rgba(${v},${v},${v + 4},0.07)`; ctx.fillRect(rnd() * Wd, rnd() * Hh, 3, 3); }
      ctx.fillStyle = 'rgba(235,235,235,0.85)'; ctx.fillRect(0, 5, Wd, 4); ctx.fillRect(0, Hh - 9, Wd, 4);
      ctx.fillStyle = 'rgba(240,200,60,0.92)'; for (let x = 96; x < Wd - 96; x += 86) ctx.fillRect(x, Hh / 2 - 3, 50, 6);
      ctx.fillStyle = 'rgba(235,235,235,0.92)';
      for (let k = 0; k < 8; k++) { ctx.fillRect(14 + k * 12, Hh * 0.3, 6, Hh * 0.4); ctx.fillRect(Wd - 20 - k * 12, Hh * 0.3, 6, Hh * 0.4); }
      ctx.font = 'bold 44px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f2f2f2';
      ctx.fillText('18', 96, Hh * 0.5); ctx.fillText('36', Wd - 96, Hh * 0.5);
    });
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(676, 26), new THREE.MeshStandardMaterial({ map: rwTex, roughness: 0.94, metalness: 0.02 }));
    rw.rotation.x = -Math.PI / 2; rw.position.set(0, 0.02, -398); rw.receiveShadow = true; g.add(rw);
    m.radarRects.push({ x0: -338, z0: -411, x1: 338, z1: -385, type: 'road' });
    // 滑行道连接带（航站楼 / 机库前）
    pad(-100, -385, 300, -381, 0x3d4147, { y: 0.018 });
    pad(-96, -334, -14, -311, 0x9c9c98, { y: 0.014 });          // 航站楼前落客广场

    /* ── v4.66 机场 2.0：助航灯光 / PAPI / 风向袋 / 停机坪高杆灯 / 第二架客机 / 机场消防站 ── */
    {
      // 合并几何的助航灯光（避免逐灯 draw call）
      const _mg = (geos, mat) => { if (!geos.length) return null; const mg = BufferGeometryUtils.mergeGeometries(geos, false); if (!mg) return null; const me = new THREE.Mesh(mg, mat); g.add(me); for (const x of geos) x.dispose(); return me; };
      const _bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
      const _cy = (r, h, x, y, z, seg = 8) => new THREE.CylinderGeometry(r, r, h, seg).translate(x, y, z);
      const edgeW = [], thrG = [], thrR = [], clsW = [], taxB = [], papiW = [], papiR = [];
      // 跑道边灯（两侧 · 每 22m 一盏 · 抬高的白色灯座）+ 跑道上沿边线
      for (let x = -330; x <= 330; x += 22) { edgeW.push(_bx(0.46, 0.18, 0.46, x, 0.24, -384.6)); edgeW.push(_cy(0.1, 0.32, x, 0.16, -384.6, 6)); edgeW.push(_bx(0.46, 0.18, 0.46, x, 0.24, -411.4)); edgeW.push(_cy(0.1, 0.32, x, 0.16, -411.4, 6)); }
      // 跑道中线灯（每 26m · 白/青交替）+ 端头阈值灯（绿进红出）
      for (let x = -318; x <= 318; x += 26) clsW.push(_bx(0.5, 0.05, 0.16, x, 0.055, -398));
      for (let z = -409; z <= -387; z += 3.6) { thrG.push(_bx(0.5, 0.2, 0.5, -333.5, 0.2, z)); thrR.push(_bx(0.5, 0.2, 0.5, 333.5, 0.2, z)); }
      // 滑行道中线引导灯（蓝色 · z=-383 沿 x）
      for (let x = -98; x <= 298; x += 12) taxB.push(_bx(0.24, 0.08, 0.6, x, 0.07, -383));
      // PAPI（4 灯：2 红 2 白，跑道东端左侧）
      for (let i = 0; i < 4; i++) { (i < 2 ? papiR : papiW).push(_bx(0.55, 0.35, 0.5, 318 - i * 2.2, 0.5, -381.2)); edgeW.push(_bx(0.16, 0.7, 0.16, 318 - i * 2.2, 0.3, -381.2)); }
      _mg(edgeW, new THREE.MeshBasicMaterial({ color: 0xfff3c4, toneMapped: false }));
      _mg(thrG, new THREE.MeshBasicMaterial({ color: 0x4dff88, toneMapped: false }));
      _mg(thrR, new THREE.MeshBasicMaterial({ color: 0xff3b4d, toneMapped: false }));
      _mg(clsW, new THREE.MeshBasicMaterial({ color: 0xdff4ff, toneMapped: false }));
      _mg(taxB, new THREE.MeshBasicMaterial({ color: 0x3a7bff, toneMapped: false }));
      _mg(papiW, new THREE.MeshBasicMaterial({ color: 0xfff6d8, toneMapped: false }));
      _mg(papiR, new THREE.MeshBasicMaterial({ color: 0xff3d3d, toneMapped: false }));
      // 风向袋（x=-310 · z=-380 附近）
      cyl(-308, -380.2, 0.07, 0.09, 4.4, 2.2, matS(0xcfd6de, { metal: 0.5, rough: 0.5 }), 8);
      cone(-306.2, -380.2, 0.34, 1.5, matS(0xff8a2a, { rough: 0.7 }), 10);   // 风向袋（锥形）
      // 停机坪高杆灯 ×4（16m 杆 + 灯盘）
      for (const [mx, mz] of [[-98, -381], [-10, -381], [100, -381], [232, -381]]) {
        cyl(mx, mz, 0.16, 0.22, 15.5, 7.75, matS(0x8a929c, { metal: 0.6, rough: 0.45 }), 8);
        box(mx, 15.6, mz, 2.6, 0.22, 0.34, matS(0x5a626c, { metal: 0.6, rough: 0.5 }));
        for (const dx of [-0.8, 0, 0.8]) box(mx + dx, 15.35, mz, 0.5, 0.14, 0.4, matS(0xfff6d8, { emissive: 0xffe9a8, ei: 2.2 }));
        m.addBox(mx - 0.24, 0, mz - 0.24, mx + 0.24, 15.6, mz + 0.24, 'metal');
      }
      // 航站楼北侧机坪滑行引导线（黄色）
      box(-55, 0.03, -381.8, 84, 0.04, 0.26, matS(0xe8c23a, { rough: 0.8 }));
      // 第二架客机（停机坪静态展示 · 停靠机库东侧机位，机头朝南）
      airliner(142, -326, Math.PI); st.landmarks++;
    }

    // ① 航站楼 T1（可进入 · 值机大厅）
    EB({
      x0: -96, z0: -379, x1: -14, z1: -334, h: 18, name: '航站楼 T1', sub: 'TERMINAL 1 · 国际航空港', accent: '#3ee6ff', facade: 0xa9b6c4, doorSide: 'south', doorPos: -55, floorColor: 0x4a525c,
      props: [
        P('counter', -80, -352, { w: 10, d: 1.2, color: 0x35424e, top: 0x6fb6cc }), P('counter', -56, -352, { w: 10, d: 1.2, color: 0x35424e, top: 0x6fb6cc }), P('counter', -32, -352, { w: 10, d: 1.2, color: 0x35424e, top: 0x6fb6cc }),
        P('sofa', -84, -366, { w: 3.2, rot: 0, color: 0x3a4a5a }), P('sofa', -74, -366, { w: 3.2, rot: 0, color: 0x3a4a5a }), P('sofa', -44, -366, { w: 3.2, rot: 0, color: 0x3a4a5a }), P('sofa', -34, -366, { w: 3.2, rot: 0, color: 0x3a4a5a }),
        P('shelf', -94.2, -362, { w: 0.9, d: 8, h: 2.6, rot: 0 }), P('shelf', -15.8, -362, { w: 0.9, d: 8, h: 2.6, rot: 0 }),
        P('desk', -90, -343, { rot: 0, color: 0x2c343e }), P('desk', -20, -343, { rot: 0, color: 0x2c343e }),
        P('plant', -91.5, -336.5), P('plant', -18.5, -336.5), P('plant', -55, -375.5),
        P('box', -24, -372, { w: 1.6, h: 1.4, d: 1.6, color: 0x8a6a4a }), P('box', -86, -372, { w: 1.4, h: 1.2, d: 1.4, color: 0x9aa2ac }),
        /* v4.66：安检通道 ×2 + 门式安检机 + 免税货架 + 候机咖啡吧 */
        P('counter', -75, -347, { w: 5.0, d: 1.0, color: 0x2f3b47, top: 0x7fc8de }), P('counter', -35, -347, { w: 5.0, d: 1.0, color: 0x2f3b47, top: 0x7fc8de }),
        P('box', -66, -347, { w: 1.1, h: 2.15, d: 0.45, color: 0x3a4652 }), P('box', -44, -347, { w: 1.1, h: 2.15, d: 0.45, color: 0x3a4652 }),
        P('shelf', -70, -369.4, { w: 6.0, d: 0.9, h: 2.3, rot: 0 }), P('shelf', -40, -369.4, { w: 5.0, d: 0.9, h: 2.3, rot: 0 }),
        P('counter', -70, -340, { w: 4.0, d: 0.8, color: 0x3c2f28, top: 0xc9a25a }), P('sofa', -64, -338.5, { w: 2.2, rot: Math.PI, color: 0x4a5a6a }), P('sofa', -76, -338.5, { w: 2.2, rot: Math.PI, color: 0x4a5a6a }),
        P('plant', -55, -344), P('plant', -55, -359),
      ],
      roof: { props: [P('ac', -80, -370, { w: 2.4, d: 2.0 }), P('ac', -30, -370, { w: 2.4, d: 2.0 }), P('tank', -55, -345)], antenna: [-18, -374] },
    });
    LQ('ap_drawer1', 'drawer', -80, -350.4, 0); LQ('ap_drawer2', 'drawer', -56, -350.4, 0); LQ('ap_drawer3', 'drawer', -32, -350.4, 0); LQ('ap_drawer4', 'drawer', -90, -344.6, 0); LQ('ap_drawer5', 'drawer', -20, -344.6, 0);
    LQ('ap_safe1', 'safe', -94.6, -336.4, 0); LQ('ap_safe2', 'safe', -15.4, -376.4, 0);
    LQ('ap_file1', 'filecab', -94.6, -373.0, 0); LQ('ap_file2', 'filecab', -15.4, -341.0, 0);
    LQ('ap_trash1', 'trash', -21.0, -337.2, 0.3); LQ('ap_trash2', 'trash', -89.0, -335.6, 0.4);
    LQ('ap_med1', 'medcab', -60.4, -377.4, 0); LQ('ap_tool1', 'toolbox', -48.0, -377.4, 0); LQ('ap_mil1', 'military', -27.0, -377.2, 0.2);
    LQ('ap_drawer6', 'drawer', -75, -348.4, 0); LQ('ap_drawer7', 'drawer', -35, -348.4, 0); LQ('ap_file3', 'filecab', -92.4, -345.6, 0); LQ('ap_trash3', 'trash', -52.0, -336.6, 0.3); LQ('ap_mil2', 'military', -17.4, -362.0, -0.2);
    NQ(-80, -354.4, Math.PI, 'stand', 'staff'); NQ(-56, -354.4, Math.PI); NQ(-32, -354.4, Math.PI); NQ(-62, -364, 0.6); NQ(-38, -362, -0.6); NQ(-48, -340, Math.PI, 'stand', 'staff');
    NQ(-75, -349, Math.PI); NQ(-35, -349, Math.PI); NQ(-70, -338.4, 0); NQ(-16, -370, 0.8);

    // ② 空管塔台
    controlTower(22, -360); st.landmarks++;
    // ③ 航空货运站（可进入）
    EB({
      x0: 40, z0: -381, x1: 96, z1: -345, h: 12, name: '航空货运站', sub: 'AIR CARGO · 航空货运', accent: '#ffb648', facade: 0x8f9298, doorSide: 'south', doorPos: 68, floorColor: 0x474c52,
      props: [
        P('shelf', 44.4, -365, { w: 1.0, d: 8, h: 3.2, rot: 0 }), P('shelf', 44.4, -355, { w: 1.0, d: 8, h: 3.2, rot: 0 }), P('shelf', 91.6, -358, { w: 1.0, d: 6, h: 3.2, rot: 0 }),
        P('shelf', 62, -379.2, { w: 7, d: 0.9, h: 3.0, rot: 0 }),
        P('box', 52, -350, { w: 2.2, h: 1.8, d: 2.2, color: 0xa8895a }), P('box', 84, -349, { w: 2.4, h: 2.0, d: 2.4, color: 0x9a7a4a }), P('box', 90, -370, { w: 1.8, h: 1.5, d: 1.8, color: 0x6a7480 }),
        P('counter', 86, -377.4, { w: 8, d: 1.0, color: 0x5a4632, top: 0xc9a25a }), P('desk', 72, -375, { rot: 0, color: 0x3a3226 }),
      ],
    });
    LQ('apc_tool1', 'toolbox', 42.6, -356, Math.PI / 2); LQ('apc_tool2', 'toolbox', 42.6, -372, Math.PI / 2); LQ('apc_mat1', 'matpile', 50, -374, 0); LQ('apc_mat2', 'matpile', 88, -354, Math.PI / 2);
    LQ('apc_mil1', 'military', 93.4, -348.6, 0); LQ('apc_mil2', 'military', 47.0, -378.6, 0); LQ('apc_safe1', 'safe', 94.2, -377.0, 0); LQ('apc_trash1', 'trash', 60, -347.0, 0.3);
    NQ(70, -362, 0.5); NQ(58, -352, 0); NQ(80, -356, Math.PI);
    // ④ 机库 02（可进入）
    EB({
      x0: 112, z0: -381, x1: 168, z1: -349, h: 14, name: '机库 02', sub: 'HANGAR 02 · 陆航机库', accent: '#ffd27a', facade: 0x66716a, doorSide: 'south', doorPos: 140, floorColor: 0x3a3e44,
      props: [
        P('shelf', 115.4, -365, { w: 0.9, d: 9, h: 3.2, rot: 0 }), P('shelf', 164.6, -365, { w: 0.9, d: 9, h: 3.2, rot: 0 }),
        P('box', 124, -376, { w: 2.2, h: 1.8, d: 2.2, color: 0x55605a }), P('box', 156, -375, { w: 2.0, h: 1.6, d: 2.0, color: 0x6a7480 }), P('box', 150, -353, { w: 1.8, h: 1.5, d: 1.8, color: 0x8a7a4a }),
        P('counter', 160, -357, { w: 6, d: 1.0, color: 0x3a443c, top: 0x94a48c }), P('desk', 120, -357, { rot: Math.PI / 2, color: 0x3a3f38 }),
      ],
      roof: { props: [P('ac', 126, -374, { w: 2.2, d: 1.8 }), P('ac', 156, -374, { w: 2.2, d: 1.8 })] },
    });
    LQ('h2_safe1', 'safe', 166.2, -378.4, 0); LQ('h2_file1', 'filecab', 166.0, -352.4, 0); LQ('h2_drawer1', 'drawer', 120, -358.6, 0);
    LQ('h2_tool1', 'toolbox', 114.8, -376.0, 0); LQ('h2_tool2', 'toolbox', 114.8, -355.0, 0); LQ('h2_med1', 'medcab', 164.6, -370.0, 0);
    LQ('h2_mil1', 'military', 162.0, -360.0, 0); LQ('h2_mil2', 'military', 140, -352.4, 0); LQ('h2_mat1', 'matpile', 132, -377, 0.2);
    NQ(128, -362, 0); NQ(146, -364, Math.PI); NQ(152, -372, 0.8);
    sign('机库 02', '#ffd27a', 6, 1.2, 'HANGAR 02', 140, 4.1, -347.8);

    // ⑤ 停机坪上的客机（静态展示）
    airliner(205, -366, 0); st.landmarks++;
    // ⑥ 机场宾馆（可进入）
    EB({
      x0: 240, z0: -381, x1: 290, z1: -349, h: 16, name: '机场宾馆', sub: 'AIRPORT INN · 24H', accent: '#b86bff', facade: 0xb7c3cf, doorSide: 'south', doorPos: 265, floorColor: 0x4d4658,
      props: [
        P('counter', 258, -375.4, { w: 8, d: 1.0, color: 0x4a3f52, top: 0xd9c8b0 }), P('sofa', 248, -362, { w: 2.4, rot: 0, color: 0x6a4a7a }), P('sofa', 278, -362, { w: 2.4, rot: Math.PI, color: 0x6a4a7a }),
        P('bed', 245, -358, { rot: 0 }), P('bed', 253, -358, { rot: 0 }), P('bed', 279, -356, { rot: 0 }), P('bed', 285, -356, { rot: 0 }),
        P('shelf', 288.4, -366, { w: 0.9, d: 6, h: 2.3, rot: 0 }), P('desk', 244, -372, { rot: 0, color: 0x4a3f52 }), P('plant', 243, -351.5), P('plant', 287, -351.5),
      ],
      roof: { props: [P('tank', 250, -372), P('ac', 280, -354, { w: 2, d: 1.6 })] },
    });
    LQ('hi_safe1', 'safe', 288.2, -378.2, 0); LQ('hi_drawer1', 'drawer', 244, -373.6, 0); LQ('hi_drawer2', 'drawer', 265.4, -376.4, 0);
    LQ('hi_file1', 'filecab', 242.2, -366.0, 0); LQ('hi_trash1', 'trash', 250, -350.4, 0.4); LQ('hi_med1', 'medcab', 283.0, -379.6, 0); LQ('hi_tool1', 'toolbox', 287.2, -358.0, 0);
    NQ(265, -372.6, Math.PI); NQ(262, -360, 0); NQ(272, -364, 2.4); NQ(250, -364.6, 0.4);

    // ⑦ 油库（3 个储罐）
    tank(-152, -364, 4.2, 10, 0xd5d9dd); tank(-140, -364, 4.2, 10, 0xd5d9dd); tank(-128, -364, 4.2, 9, 0xcfd8cf);
    box(-140, 0.35, -356, 30, 0.7, 0.5, matS(0x9aa2ac, { metal: 0.6 }));
    sign('航油储罐区 · 易燃', '#ffd27a', 7, 1.2, 'JET A-1 FUEL FARM', -140, 10.6, -352.6);
    LQ('apf_mil1', 'military', -156.4, -352.0, 0.3); LQ('apf_tool1', 'toolbox', -122.0, -352.4, 0);
    // ⑧ 停车场（白线车位 + 静态车）
    pad(-186, -382, -100, -312, 0x3b3f46, { y: 0.014 });
    for (let k = -180; k <= -108; k += 6) { box(k, 0.03, -372, 0.12, 0.05, 4.6, matS(0xe6e6e6, { rough: 0.8 })); box(k, 0.03, -322, 0.12, 0.05, 4.6, matS(0xe6e6e6, { rough: 0.8 })); }
    // ⑨ 航空物流仓库（可进入）
    EB({
      x0: -300, z0: -380, x1: -236, z1: -348, h: 13, name: '航空物流仓库', sub: 'AIR LOGISTICS · 保税仓', accent: '#ffb648', facade: 0x8f9298, doorSide: 'east', doorPos: -364, floorColor: 0x474c52,
      props: [
        P('shelf', -296.4, -366, { w: 1.0, d: 8, h: 3.2, rot: 0 }), P('shelf', -296.4, -355, { w: 1.0, d: 8, h: 3.2, rot: 0 }), P('shelf', -270, -378.2, { w: 8, d: 0.9, h: 3.0, rot: 0 }),
        P('shelf', -250, -378.2, { w: 8, d: 0.9, h: 3.0, rot: 0 }),
        P('box', -272, -356, { w: 2.4, h: 2.0, d: 2.4, color: 0xa8895a }), P('box', -256, -370, { w: 2.0, h: 1.6, d: 2.0, color: 0x9a7a4a }), P('counter', -238.6, -355, { w: 1.0, d: 6, color: 0x5a4632, top: 0xc9a25a }),   // v2.8：柜台原档住东门（门洞 z −365..−363），南移让出通道
      ],
    });
    LQ('al_tool1', 'toolbox', -298.6, -352, Math.PI / 2); LQ('al_tool2', 'toolbox', -298.6, -374, Math.PI / 2); LQ('al_mat1', 'matpile', -264, -352, 0); LQ('al_mat2', 'matpile', -246, -374, Math.PI / 2);
    LQ('al_safe1', 'safe', -298.2, -378.4, 0); LQ('al_trash1', 'trash', -238.0, -350.4, 0.3); LQ('al_mil1', 'military', -284, -378.6, 0.3); LQ('al_med1', 'medcab', -252, -350.0, 0);
    NQ(-262, -362, 0.4); NQ(-250, -358, Math.PI); NQ(-290, -352, 0.8);

    // ⑩ 航站楼前广场：值机口指示牌 / 长椅 / 出租车候客区
    sign('国际航空港', '#3ee6ff', 10, 1.6, 'NEON CITY INTERNATIONAL AIRPORT · 临空经济区', -55, 8.0, -311.2, 0);
    bench(-88, -318, 0); bench(-22, -318, 0); bench(-82, -325, 0); bench(-28, -325, 0);
    tree(-92, -314, 1.0); tree(-18, -314, 1.0); tree(-70, -313.5, 0.9); tree(-40, -313.5, 0.9);
    tree(-84, -313.8, 0.9); tree(-58, -313.6, 0.85); tree(-28, -313.8, 0.9); bench(-46, -322, 0); bench(-66, -322, 0);
    sign('出租车候客区', '#ffd166', 4.2, 1.0, 'TAXI RANK · 请有序排队', -112, 3.4, -314.2, 0);
    LQ('app_trash1', 'trash', -98, -316, 0.4); LQ('app_tool1', 'toolbox', -40, -330, 0.2); LQ('app_mil1', 'military', 104, -338, -0.3); LQ('app_trash2', 'trash', 96, -352, 0.2);
    crate(98, -336, 1.4, 1.2, 0x6a7480); crate(102, -334, 1.2, 1.0, 0x8a7a4a);
    crate(-190, -340, 1.5, 1.3, 0x6a7480); crate(-195, -344, 1.2, 1.0, 0x8a7a4a);
    NQ(-70, -326, Math.PI); NQ(-40, -326, Math.PI); NQ(100, -338, 0); NQ(232, -344, -Math.PI / 2); NQ(-160, -330, 0.6);

    // ⑭ v4.66：机场消防站（ARFF · 可进入 + 2 辆消防车 + 消防员 NPC）
    EB({
      x0: 184, z0: -336, x1: 232, z1: -314, h: 10, name: '机场消防站', sub: 'ARFF STATION 01 · 消防救援', accent: '#ff4d3a', facade: 0xb23c2e, doorSide: 'south', doorPos: 208, floorColor: 0x4a3f3c,
      props: [
        P('counter', 200, -330.6, { w: 6.0, d: 1.0, color: 0x3a2b28, top: 0xd94a2e }),
        P('shelf', 186.4, -326, { w: 0.95, d: 8, h: 2.6, rot: 0 }), P('shelf', 229.6, -326, { w: 0.95, d: 8, h: 2.6, rot: 0 }),
        P('box', 216, -333, { w: 1.4, h: 1.9, d: 1.4, color: 0x8a2f24 }), P('box', 222, -333, { w: 1.4, h: 1.9, d: 1.4, color: 0x8a2f24 }),
        P('box', 226, -320, { w: 1.6, h: 1.2, d: 1.1, color: 0xc9a227 }), P('box', 198, -321, { w: 2.4, h: 1.0, d: 1.0, color: 0x9aa2ac }),
        P('desk', 210, -321, { rot: 0, color: 0x3a322e }), P('sofa', 218, -318.6, { w: 2.4, rot: Math.PI, color: 0x7a2a22 }), P('plant', 186, -316), P('plant', 230, -316),
      ],
      roof: { props: [P('ac', 196, -328, { w: 2.4, d: 1.8 }), P('tank', 224, -326), P('ac', 216, -322, { w: 2.0, d: 1.6 })], antenna: [228, -332] },
    });
    LQ('arff_tool1', 'toolbox', 186.4, -318, 0); LQ('arff_tool2', 'toolbox', 229.4, -332.6, 0); LQ('arff_med1', 'medcab', 188.6, -334.2, 0);
    LQ('arff_mil1', 'military', 230.2, -320.0, 0); LQ('arff_safe1', 'safe', 208.6, -331.8, 0); LQ('arff_file1', 'filecab', 204.0, -334.2, 0); LQ('arff_trash1', 'trash', 204, -315.2, 0.3);
    sign('机场消防站', '#ff4d3a', 8, 1.2, 'ARFF STATION 01 · 消防救援', 208, 5.0, -313.2, 0);
    NQ(208, -332.6, Math.PI, 'stand', 'staff'); NQ(204, -323, 0.4); NQ(220, -322, -0.5);
    fireTruck(199, -310.6, Math.PI / 2); fireTruck(217, -310.6, Math.PI / 2);
    // 消防站前警示桩 + 泡沫罐
    for (const bx of [192, 226]) cyl(bx, -311, 0.3, 0.3, 0.9, 0.57, matS(0xc42a22, { rough: 0.6, metal: 0.2 }), 12);
    crate(230, -311.5, 1.3, 1.0, 0x9a2f24); crate(178, -344, 1.5, 1.2, 0x8a7a4a);

    // ⑪ 空地
    addLot({ x0: -232, z0: -380, x1: -200, z1: -350, name: '空港西空地', region: RG });

    // ⑫ 载具：可驾驶 + 静态
    m.vehicleSpawns.push(
      { id: 'ap_suv', kind: 'suv', x: -150, z: -322, yaw: Math.PI / 2 }, { id: 'ap_van', kind: 'van', x: -172, z: -326, yaw: Math.PI / 2 },
      { id: 'ap_pickup', kind: 'pickup', x: 105, z: -322, yaw: 0 }, { id: 'ap_taxi', kind: 'taxi', x: 181, z: -342, yaw: Math.PI / 2 },
      { id: 'heli2', kind: 'heli', x: 258, z: -326, yaw: 0 },
    );
    m.staticCars.push(
      { kind: 'taxi', x: -125, z: -320, yaw: Math.PI / 2, color: 0xf2c94c }, { kind: 'suv', x: -160, z: -336, yaw: Math.PI / 2, color: 0x4a5a6a },
      { kind: 'van', x: 95, z: -350, yaw: Math.PI, color: 0xd8dbe2 }, { kind: 'pickup', x: 128, z: -344, yaw: 0, color: 0x8a7a4a },
      { kind: 'taxi', x: -112, z: -320, yaw: Math.PI / 2, color: 0xf2c94c }, { kind: 'van', x: 118, z: -346, yaw: 0.2, color: 0xcfd6dd }, { kind: 'suv', x: 166, z: -338, yaw: Math.PI, color: 0x3a4a5a },
    );

    // ⑬ 行人路线
    WP.push(
      { pts: [[-330, -315], [-220, -315], [-104, -315]], region: RG },
      { pts: [[-95, -322], [-60, -322], [-12, -322]], region: RG },
      { pts: [[12, -322], [60, -322], [110, -322]], region: RG },
      { pts: [[112, -322], [170, -322], [236, -322]], region: RG },
      { pts: [[238, -322], [280, -322], [330, -322]], region: RG },
    );
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ④ 东 · 东岸金融新城 CBD（x ∈ [310, 413] · 金融大道 x=362 两侧）
     ═══════════════════════════════════════════════════════════════════════ */
  {
    const RG = 'cbd';
    const LQ = (id, kind, x, z, yaw = 0, y = 0.15) => L(id, kind, x, z, yaw, y, RG);
    const NQ = (x, z, yaw = 0, kind = 'stand', role) => N(x, z, yaw, kind, role);
    pad(310, -330, 356, 330, 0x9a9a96, { y: 0.013 });       // 西侧人行道 / 楼前地坪
    pad(368, -330, 413, 330, 0x9a9a96, { y: 0.013 });       // 东侧地坪

    /* —— 西侧 8 栋（x 314..354）—— */
    // 1. 环球金融中心（72m）
    EB({
      x0: 314, z0: -312, x1: 354, z1: -256, h: 72, name: '环球金融中心', sub: 'GLOBAL FINANCE CENTER · 东岸', accent: '#ffc23d', facade: 0x8f9bab, doorSide: 'east', doorPos: -284, floorColor: 0x4c5058, cornice: true,
      props: [
        P('counter', 334, -308.4, { w: 12, d: 1.2, color: 0x2e343c, top: 0xd9b45a }), P('counter', 350.4, -298, { w: 1.0, d: 6, color: 0x2e343c, top: 0xd9b45a }),
        P('sofa', 324, -300, { w: 3.0, rot: Math.PI, color: 0x2f3a48 }), P('sofa', 344, -300, { w: 3.0, rot: Math.PI, color: 0x2f3a48 }),
        P('desk', 320, -274, { rot: 0, color: 0x2c343e }), P('desk', 320, -286, { rot: 0, color: 0x2c343e }), P('desk', 330, -274, { rot: 0, color: 0x2c343e }),
        P('shelf', 316.6, -276, { w: 0.9, d: 5, h: 2.4, rot: 0 }), P('shelf', 316.6, -290, { w: 0.9, d: 5, h: 2.4, rot: 0 }),
        P('plant', 318, -310), P('plant', 350, -310), P('plant', 318, -260), P('plant', 350, -260),
        P('vault', 336, -258.6, { w: 3.0, h: 2.7 }),
      ],
      roof: { props: [P('ac', 322, -304, { w: 2.6, d: 2.2 }), P('ac', 346, -264, { w: 2.6, d: 2.2 }), P('tank', 322, -264)], antenna: [350, -306] },
    });
    LQ('gfc_safe1', 'safe', 352.2, -262.0, 0); LQ('gfc_safe2', 'safe', 316.6, -304.4, 0); LQ('gfc_vault1', 'vaultsafe', 340.6, -260.2, 0);
    LQ('gfc_drawer1', 'drawer', 320, -275.6, 0); LQ('gfc_drawer2', 'drawer', 330, -275.6, 0); LQ('gfc_drawer3', 'drawer', 320, -287.6, 0);
    LQ('gfc_file1', 'filecab', 316.4, -259.4, 0); LQ('gfc_file2', 'filecab', 352.4, -306.0, 0); LQ('gfc_trash1', 'trash', 348, -260.4, 0.3);
    NQ(332, -304.4, 0, 'stand', 'reception'); NQ(322, -280, 0.4); NQ(342, -288, -0.5); NQ(346, -270, Math.PI, 'stand', 'staff'); NQ(328, -264, 1.4);

    // 2. 东岸证券交易所（50m）
    EB({
      x0: 314, z0: -236, x1: 354, z1: -184, h: 50, name: '东岸证券交易所', sub: 'EAST COAST STOCK EXCHANGE', accent: '#3ee6ff', facade: 0x7f8fa3, doorSide: 'east', doorPos: -210, floorColor: 0x49505a, cornice: true,
      props: [
        P('desk', 322, -228, { rot: 0, color: 0x2c343e }), P('desk', 330, -228, { rot: 0, color: 0x2c343e }), P('desk', 338, -228, { rot: 0, color: 0x2c343e }), P('desk', 346, -228, { rot: 0, color: 0x2c343e }),
        P('desk', 322, -212, { rot: Math.PI, color: 0x2c343e }), P('desk', 330, -212, { rot: Math.PI, color: 0x2c343e }), P('desk', 338, -212, { rot: Math.PI, color: 0x2c343e }), P('desk', 346, -212, { rot: Math.PI, color: 0x2c343e }),
        P('counter', 334, -234.4, { w: 10, d: 1.0, color: 0x35424e, top: 0x6fb6cc }), P('shelf', 316.6, -222, { w: 0.9, d: 6, h: 2.4, rot: 0 }),
        P('screen', 334, -186.4, { w: 9, h: 2.4 }), P('plant', 350, -232), P('plant', 316, -188),
      ],
      roof: { props: [P('ac', 322, -230, { w: 2.4, d: 2.0 }), P('ac', 346, -190, { w: 2.4, d: 2.0 })], antenna: [350, -190] },
    });
    LQ('sec_drawer1', 'drawer', 322, -229.6, 0); LQ('sec_drawer2', 'drawer', 330, -229.6, 0); LQ('sec_drawer3', 'drawer', 338, -229.6, 0); LQ('sec_drawer4', 'drawer', 346, -229.6, 0);
    LQ('sec_drawer5', 'drawer', 322, -210.4, 0); LQ('sec_drawer6', 'drawer', 338, -210.4, 0);
    LQ('sec_safe1', 'safe', 352.2, -232.4, 0); LQ('sec_safe2', 'safe', 316.4, -186.4, 0); LQ('sec_file1', 'filecab', 352.4, -188.0, 0); LQ('sec_trash1', 'trash', 348, -186.6, 0.3); LQ('sec_mil1', 'military', 316.2, -233.6, 0.2);
    NQ(334, -230.6, 0, 'stand', 'reception'); NQ(326, -218, Math.PI); NQ(342, -202, 0.5); NQ(330, -194, 0.9);

    // 3. 星辰大酒店（38m）
    EB({
      x0: 314, z0: -164, x1: 354, z1: -110, h: 38, name: '星辰大酒店', sub: 'STAR HOTEL · 五星', accent: '#ff9ad5', facade: 0x8a7d94, doorSide: 'east', doorPos: -137, floorColor: 0x4a4452, cornice: true,
      props: [
        P('counter', 330, -160.4, { w: 10, d: 1.0, color: 0x4a3f52, top: 0xd9c8b0 }), P('sofa', 322, -148, { w: 3.0, rot: 0, color: 0x7a4a6a }), P('sofa', 344, -148, { w: 3.0, rot: 0, color: 0x7a4a6a }),
        P('bed', 320, -124, { rot: 0 }), P('bed', 328, -124, { rot: 0 }), P('bed', 336, -124, { rot: 0 }), P('bed', 344, -124, { rot: 0 }),
        P('desk', 320, -136, { rot: 0, color: 0x4a3f52 }), P('shelf', 316.6, -152, { w: 0.9, d: 5, h: 2.3, rot: 0 }), P('plant', 318, -114), P('plant', 350, -114), P('plant', 318, -162),
        P('box', 348, -138, { w: 1.8, h: 1.5, d: 1.8, color: 0x8a6a4a }),
      ],
      roof: { props: [P('tank', 322, -154), P('ac', 344, -156, { w: 2.0, d: 1.6 }), P('ac', 340, -116, { w: 2.0, d: 1.6 })] },
    });
    LQ('htl_safe1', 'safe', 352.2, -160.4, 0); LQ('htl_drawer1', 'drawer', 320, -137.6, 0); LQ('htl_file1', 'filecab', 316.4, -115.0, 0);
    LQ('htl_trash1', 'trash', 348, -114.6, 0.4); LQ('htl_med1', 'medcab', 316.4, -142.0, 0); LQ('htl_tool1', 'toolbox', 352.4, -122.0, 0); LQ('htl_mil1', 'military', 352.2, -146.0, 0);
    NQ(330, -158.2, 0, 'stand', 'reception'); NQ(338, -152, Math.PI); NQ(324, -128, 0); NQ(346, -130, 1.4); NQ(326, -116, 0.4);

    // 4. 金融公寓 A（30m）
    EB({
      x0: 314, z0: -90, x1: 354, z1: -44, h: 30, name: '金融公寓 A', sub: 'FINANCE RESIDENCES · 1F 大堂', accent: '#8fd3ff', facade: 0x6f7c86, doorSide: 'east', doorPos: -67, floorColor: 0x3d484e,
      props: [
        P('counter', 330, -86.4, { w: 8, d: 1.0, color: 0x3a4a52, top: 0xb9c8cc }), P('desk', 320, -78, { rot: 0, color: 0x3a4a52 }), P('desk', 324, -64, { rot: Math.PI / 2, color: 0x3a4a52 }),
        P('bed', 322, -50, { rot: 0 }), P('bed', 330, -50, { rot: 0 }), P('shelf', 316.6, -74, { w: 0.9, d: 5, h: 2.3, rot: 0 }), P('shelf', 352.4, -76, { w: 0.9, d: 5, h: 2.3, rot: 0 }),
        P('plant', 318, -47), P('plant', 350, -47), P('box', 344, -84, { w: 1.6, h: 1.4, d: 1.6, color: 0x8a6a4a }),
      ],
      roof: { props: [P('tank', 322, -80), P('ac', 344, -52, { w: 2.0, d: 1.6 })] },
    });
    LQ('fa_safe1', 'safe', 316.4, -86.0, 0); LQ('fa_drawer1', 'drawer', 320, -79.6, 0); LQ('fa_drawer2', 'drawer', 325.4, -64, Math.PI / 2);
    LQ('fa_file1', 'filecab', 352.4, -86.0, 0); LQ('fa_trash1', 'trash', 348, -48.6, 0.4); LQ('fa_med1', 'medcab', 316.4, -54.0, 0); LQ('fa_tool1', 'toolbox', 352.4, -60.0, 0);
    NQ(330, -84.2, 0, 'stand', 'reception'); NQ(328, -70, 0.6); NQ(340, -64, Math.PI); NQ(322, -56, 0.3);

    // 5. 东岸购物中心（20m）
    EB({
      x0: 314, z0: -24, x1: 354, z1: 40, h: 20, name: '东岸购物中心', sub: 'EAST COAST MALL · 1F 百货', accent: '#ff3d81', facade: 0xa9a0b8, doorSide: 'east', doorPos: 8, floorColor: 0x565064,
      props: [
        P('shelf', 322, -16, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', 334, -16, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', 346, -16, { w: 1.0, d: 8, h: 2.4, rot: 0 }),
        P('shelf', 322, 14, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', 334, 14, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', 346, 14, { w: 1.0, d: 8, h: 2.4, rot: 0 }),
        P('shelf', 316.6, 30, { w: 0.9, d: 8, h: 2.4, rot: 0 }), P('shelf', 352.4, 30, { w: 0.9, d: 8, h: 2.4, rot: 0 }),
        P('counter', 330, 36.4, { w: 10, d: 1.0, color: 0x5a4632, top: 0xd9a55a }), P('box', 326, 24, { w: 1.8, h: 1.5, d: 1.8, color: 0xff8fb0 }), P('box', 338, 24, { w: 1.6, h: 1.3, d: 1.6, color: 0xffd27a }),
        P('plant', 318, -20), P('plant', 350, -20), P('desk', 330, -4, { rot: 0, color: 0x3a3226 }),
      ],
    });
    LQ('mall2_tool1', 'toolbox', 316.4, -20.0, 0); LQ('mall2_tool2', 'toolbox', 352.4, -8.0, 0); LQ('mall2_safe1', 'safe', 352.2, 38.6, 0); LQ('mall2_safe2', 'safe', 316.4, 38.0, 0);
    LQ('mall2_drawer1', 'drawer', 330, -2.4, 0); LQ('mall2_trash1', 'trash', 348, -21.2, 0.4); LQ('mall2_trash2', 'trash', 320, 37.6, 0.2); LQ('mall2_med1', 'medcab', 344, 36.6, 0);
    NQ(332, 30.6, 0, 'stand', 'reception'); NQ(326, -10, 0.6); NQ(342, 2, Math.PI); NQ(324, 22, -0.4); NQ(340, 28, 0.8);

    // 6. 东岸金融大厦（46m）
    EB({
      x0: 314, z0: 60, x1: 354, z1: 108, h: 46, name: '东岸金融大厦', sub: 'EAST COAST FINANCIAL TOWER', accent: '#ffc23d', facade: 0x8a96a6, doorSide: 'east', doorPos: 84, floorColor: 0x474c54, cornice: true,
      props: [
        P('counter', 334, 64.4, { w: 10, d: 1.0, color: 0x2e343c, top: 0xd9b45a }), P('desk', 322, 74, { rot: 0, color: 0x2c343e }), P('desk', 322, 86, { rot: 0, color: 0x2c343e }), P('desk', 340, 74, { rot: 0, color: 0x2c343e }), P('desk', 340, 86, { rot: 0, color: 0x2c343e }),
        P('shelf', 316.6, 94, { w: 0.9, d: 6, h: 2.4, rot: 0 }), P('shelf', 352.4, 96, { w: 0.9, d: 5, h: 2.4, rot: 0 }), P('plant', 318, 104), P('plant', 350, 104), P('sofa', 348, 68, { w: 2.4, rot: Math.PI, color: 0x2f3a48 }),
      ],
      roof: { props: [P('ac', 322, 96, { w: 2.4, d: 2.0 }), P('ac', 346, 66, { w: 2.4, d: 2.0 })], antenna: [350, 100] },
    });
    LQ('finb_drawer1', 'drawer', 322, 75.6, 0); LQ('finb_drawer2', 'drawer', 322, 87.6, 0); LQ('finb_drawer3', 'drawer', 340, 75.6, 0); LQ('finb_drawer4', 'drawer', 340, 87.6, 0);
    LQ('finb_safe1', 'safe', 352.2, 102.0, 0); LQ('finb_file1', 'filecab', 316.4, 64.0, 0); LQ('finb_trash1', 'trash', 348, 104.6, 0.3); LQ('finb_mil1', 'military', 316.2, 100.4, 0.2);
    NQ(332, 66.2, 0, 'stand', 'reception'); NQ(326, 80, 0.5); NQ(344, 92, Math.PI); NQ(330, 98, 0.8);

    // 7. 东岸会展中心（18m）
    EB({
      x0: 314, z0: 128, x1: 354, z1: 200, h: 18, name: '东岸会展中心', sub: 'EXPO CENTER · 1 号馆', accent: '#7dffb0', facade: 0x9fb0b8, doorSide: 'east', doorPos: 164, floorColor: 0x4c545a,
      props: [
        P('counter', 330, 132.4, { w: 12, d: 1.2, color: 0x35424e, top: 0x6fb6cc }), P('sofa', 320, 170, { w: 3.0, rot: Math.PI / 2, color: 0x3a4a5a }), P('sofa', 346, 150, { w: 3.0, rot: -Math.PI / 2, color: 0x3a4a5a }),
        P('box', 322, 142, { w: 2.4, h: 2.0, d: 2.4, color: 0xd9dee4 }), P('box', 322, 188, { w: 2.2, h: 1.8, d: 2.2, color: 0x3e6fa0 }), P('box', 346, 184, { w: 2.4, h: 2.0, d: 2.4, color: 0xd9dee4 }),
        P('shelf', 316.6, 156, { w: 0.9, d: 7, h: 2.6, rot: 0 }), P('shelf', 352.4, 176, { w: 0.9, d: 7, h: 2.6, rot: 0 }), P('desk', 334, 194, { rot: 0, color: 0x2c343e }), P('plant', 318, 196), P('plant', 350, 132),
      ],
      roof: { props: [P('ac', 324, 140, { w: 2.6, d: 2.2 }), P('ac', 344, 190, { w: 2.6, d: 2.2 })] },
    });
    LQ('expo_safe1', 'safe', 352.2, 134.4, 0); LQ('expo_drawer1', 'drawer', 334, 195.6, 0); LQ('expo_file1', 'filecab', 316.4, 190.0, 0); LQ('expo_file2', 'filecab', 316.4, 134.0, 0);
    LQ('expo_tool1', 'toolbox', 352.4, 142.0, 0); LQ('expo_trash1', 'trash', 348, 196.6, 0.3); LQ('expo_trash2', 'trash', 320, 196.6, 0.2); LQ('expo_med1', 'medcab', 344, 132.6, 0);
    NQ(332, 136, 0, 'stand', 'reception'); NQ(326, 150, 0.4); NQ(344, 164, Math.PI); NQ(328, 180, 0.9); NQ(340, 190, -0.6);

    // 8. 东岸公寓 B（26m）
    EB({
      x0: 314, z0: 220, x1: 354, z1: 270, h: 26, name: '东岸公寓 B', sub: 'EAST COAST RESIDENCES', accent: '#ff9ad5', facade: 0x7d7686, doorSide: 'east', doorPos: 245, floorColor: 0x4a4452,
      props: [
        P('counter', 330, 224.4, { w: 8, d: 1.0, color: 0x4a3f52, top: 0xd9c8b0 }), P('desk', 320, 234, { rot: 0, color: 0x4a3f52 }), P('desk', 322, 252, { rot: Math.PI / 2, color: 0x4a3f52 }),
        P('bed', 322, 264, { rot: 0 }), P('bed', 330, 264, { rot: 0 }), P('shelf', 352.4, 238, { w: 0.9, d: 6, h: 2.3, rot: 0 }), P('plant', 318, 226), P('plant', 350, 266), P('box', 346, 256, { w: 1.6, h: 1.4, d: 1.6, color: 0x8a6a4a }),
      ],
      roof: { props: [P('tank', 322, 240), P('ac', 344, 262, { w: 2.0, d: 1.6 })] },
    });
    LQ('apb_safe1', 'safe', 352.2, 266.0, 0); LQ('apb_drawer1', 'drawer', 320, 235.6, 0); LQ('apb_drawer2', 'drawer', 323.4, 252, Math.PI / 2);
    LQ('apb_file1', 'filecab', 316.4, 226.0, 0); LQ('apb_trash1', 'trash', 348, 226.6, 0.2); LQ('apb_med1', 'medcab', 344, 268.4, 0); LQ('apb_tool1', 'toolbox', 316.4, 248.0, 0);
    NQ(330, 226.2, 0, 'stand', 'reception'); NQ(328, 242, 0.4); NQ(342, 256, Math.PI); NQ(324, 260, 0.8);

    /* —— 东侧 5 栋（x 372..410）+ 广场 + 电视塔 + 空地 —— */
    // 9. 科创中心（34m）
    EB({
      x0: 372, z0: -312, x1: 410, z1: -260, h: 34, name: '东岸科创中心', sub: 'TECH HUB · 孵化器', accent: '#64ffda', facade: 0x7c8a92, doorSide: 'west', doorPos: -286, floorColor: 0x3f4a50, cornice: true,
      props: [
        P('counter', 392, -308.2, { w: 10, d: 1.0, color: 0x2e3a44, top: 0x62c8b8 }), P('desk', 380, -294, { rot: 0, color: 0x2e3a44 }), P('desk', 390, -294, { rot: 0, color: 0x2e3a44 }), P('desk', 400, -294, { rot: 0, color: 0x2e3a44 }),
        P('desk', 380, -276, { rot: Math.PI, color: 0x2e3a44 }), P('desk', 390, -276, { rot: Math.PI, color: 0x2e3a44 }), P('desk', 400, -276, { rot: Math.PI, color: 0x2e3a44 }),
        P('shelf', 408.4, -290, { w: 0.9, d: 6, h: 2.4, rot: 0 }), P('shelf', 408.4, -272, { w: 0.9, d: 6, h: 2.4, rot: 0 }), P('plant', 375, -263), P('plant', 406, -263),
      ],
      roof: { props: [P('ac', 380, -304, { w: 2.4, d: 2.0 }), P('ac', 402, -268, { w: 2.4, d: 2.0 })], antenna: [406, -304] },
    });
    LQ('tech_drawer1', 'drawer', 380, -292.4, 0); LQ('tech_drawer2', 'drawer', 390, -292.4, 0); LQ('tech_drawer3', 'drawer', 400, -292.4, 0); LQ('tech_drawer4', 'drawer', 380, -277.6, 0);
    LQ('tech_safe1', 'safe', 374.4, -308.0, 0); LQ('tech_file1', 'filecab', 374.4, -264.0, 0); LQ('tech_tool1', 'toolbox', 406.8, -264.0, 0); LQ('tech_trash1', 'trash', 404, -263.4, 0.3);
    NQ(392, -306.2, 0, 'stand', 'reception'); NQ(384, -284, 0.4); NQ(400, -282, -0.4); NQ(394, -268, Math.PI);

    // 10. 东岸国际银行（58m · 金库大保险柜）
    EB({
      x0: 372, z0: -240, x1: 410, z1: -186, h: 58, name: '东岸国际银行', sub: 'EAST COAST INTERNATIONAL BANK', accent: '#ffd34a', facade: 0x94a0ac, doorSide: 'west', doorPos: -213, floorColor: 0x4a4e56, cornice: true,
      props: [
        P('counter', 392, -236.2, { w: 12, d: 1.2, color: 0x353b44, top: 0xd9b45a }), P('counter', 406.4, -226, { w: 1.0, d: 6, color: 0x353b44, top: 0xd9b45a }),
        P('sofa', 382, -222, { w: 3.0, rot: Math.PI, color: 0x2f3a48 }), P('sofa', 398, -222, { w: 3.0, rot: Math.PI, color: 0x2f3a48 }),
        P('desk', 380, -202, { rot: 0, color: 0x2c343e }), P('desk', 390, -202, { rot: 0, color: 0x2c343e }), P('desk', 400, -202, { rot: 0, color: 0x2c343e }),
        P('shelf', 374.6, -204, { w: 0.9, d: 5, h: 2.4, rot: 0 }), P('plant', 376, -238), P('plant', 406, -190),
        P('vault', 392, -188.4, { w: 3.2, h: 2.7 }),
      ],
      roof: { props: [P('ac', 380, -232, { w: 2.6, d: 2.2 }), P('ac', 402, -196, { w: 2.6, d: 2.2 }), P('tank', 380, -196)], antenna: [406, -232] },
    });
    LQ('bank_safe1', 'safe', 408.2, -236.0, 0); LQ('bank_safe2', 'safe', 374.4, -232.0, 0); LQ('bank_vault1', 'vaultsafe', 396.6, -189.8, 0);
    LQ('bank_drawer1', 'drawer', 380, -200.4, 0); LQ('bank_drawer2', 'drawer', 390, -200.4, 0); LQ('bank_drawer3', 'drawer', 400, -200.4, 0);
    LQ('bank_file1', 'filecab', 408.4, -190.0, 0); LQ('bank_trash1', 'trash', 404, -238.6, 0.3); LQ('bank_mil1', 'military', 374.4, -190.4, 0.2);
    NQ(392, -234.4, 0, 'stand', 'reception'); NQ(384, -212, 0.4); NQ(400, -208, -0.5); NQ(396, -196, Math.PI, 'stand', 'staff');

    // 11. 东岸保险大厦（42m）
    EB({
      x0: 372, z0: -166, x1: 410, z1: -114, h: 42, name: '东岸保险大厦', sub: 'EAST COAST INSURANCE', accent: '#4d9bff', facade: 0x8391a2, doorSide: 'west', doorPos: -140, floorColor: 0x444c56, cornice: true,
      props: [
        P('counter', 392, -162.2, { w: 10, d: 1.0, color: 0x35424e, top: 0x6fb6cc }), P('desk', 380, -150, { rot: 0, color: 0x2c343e }), P('desk', 390, -150, { rot: 0, color: 0x2c343e }), P('desk', 400, -150, { rot: 0, color: 0x2c343e }),
        P('desk', 380, -130, { rot: Math.PI, color: 0x2c343e }), P('desk', 390, -130, { rot: Math.PI, color: 0x2c343e }), P('desk', 400, -130, { rot: Math.PI, color: 0x2c343e }),
        P('shelf', 408.4, -142, { w: 0.9, d: 6, h: 2.4, rot: 0 }), P('plant', 375, -118), P('plant', 406, -118),
      ],
      roof: { props: [P('ac', 380, -158, { w: 2.4, d: 2.0 }), P('ac', 402, -122, { w: 2.4, d: 2.0 })], antenna: [406, -158] },
    });
    LQ('ins_drawer1', 'drawer', 380, -148.4, 0); LQ('ins_drawer2', 'drawer', 390, -148.4, 0); LQ('ins_drawer3', 'drawer', 400, -148.4, 0); LQ('ins_drawer4', 'drawer', 390, -131.6, 0);
    LQ('ins_safe1', 'safe', 408.2, -118.0, 0); LQ('ins_file1', 'filecab', 374.4, -164.0, 0); LQ('ins_trash1', 'trash', 404, -118.6, 0.4); LQ('ins_med1', 'medcab', 374.4, -122.0, 0);
    NQ(392, -160.4, 0, 'stand', 'reception'); NQ(384, -140, 0.4); NQ(400, -138, -0.4); NQ(394, -124, Math.PI);

    // 12. 东岸公寓 C（28m）
    EB({
      x0: 372, z0: -94, x1: 410, z1: -46, h: 28, name: '东岸公寓 C', sub: 'EAST COAST RESIDENCES C', accent: '#ff9ad5', facade: 0x7d7686, doorSide: 'west', doorPos: -70, floorColor: 0x4a4452,
      props: [
        P('counter', 392, -90.2, { w: 8, d: 1.0, color: 0x4a3f52, top: 0xd9c8b0 }), P('desk', 380, -80, { rot: 0, color: 0x4a3f52 }), P('desk', 382, -62, { rot: Math.PI / 2, color: 0x4a3f52 }),
        P('bed', 380, -52, { rot: 0 }), P('bed', 388, -52, { rot: 0 }), P('shelf', 408.4, -74, { w: 0.9, d: 5, h: 2.3, rot: 0 }), P('plant', 376, -92), P('plant', 406, -50), P('box', 402, -86, { w: 1.6, h: 1.4, d: 1.6, color: 0x8a6a4a }),
      ],
      roof: { props: [P('tank', 380, -84), P('ac', 402, -54, { w: 2.0, d: 1.6 })] },
    });
    LQ('resc_safe1', 'safe', 408.2, -90.0, 0); LQ('resc_drawer1', 'drawer', 380, -81.6, 0); LQ('resc_drawer2', 'drawer', 383.4, -62, Math.PI / 2);
    LQ('resc_file1', 'filecab', 374.4, -90.0, 0); LQ('resc_trash1', 'trash', 404, -50.6, 0.3); LQ('resc_med1', 'medcab', 374.4, -54.0, 0); LQ('resc_tool1', 'toolbox', 408.4, -66.0, 0);
    NQ(392, -88.2, 0, 'stand', 'reception'); NQ(386, -76, 0.4); NQ(400, -66, Math.PI); NQ(384, -56, 0.6);

    // 13. 金融广场（喷泉 + 树 + 长椅）
    pad(374, -26, 408, 62, 0x8f9096, { y: 0.016 });
    fountain(391, 18, 5); st.landmarks++;
    bench(378, 6, Math.PI / 2); bench(404, 6, -Math.PI / 2); bench(378, 32, Math.PI / 2); bench(404, 32, -Math.PI / 2);
    tree(377, -18, 1.0); tree(405, -18, 1.0); tree(377, 52, 1.0); tree(405, 52, 1.0); tree(391, 48, 0.9);
    LQ('plz_trash1', 'trash', 376, 2, 0.3); LQ('plz_trash2', 'trash', 406, 44, 0.3); LQ('plz_mil1', 'military', 405, -22, -0.3);
    NQ(384, 24, 0.4); NQ(398, 10, Math.PI); NQ(396, 40, 0.8);

    // 14. 东岸电视塔（84m 地标）
    tvTower(391, 104); st.landmarks++;
    // 15. 东岸数码城（24m）
    EB({
      x0: 372, z0: 132, x1: 410, z1: 186, h: 24, name: '东岸数码城', sub: 'DIGITAL PLAZA · 3C 卖场', accent: '#3ee6ff', facade: 0x7a8794, doorSide: 'west', doorPos: 159, floorColor: 0x3e4650,
      props: [
        P('shelf', 380, 140, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', 390, 140, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', 400, 140, { w: 1.0, d: 8, h: 2.4, rot: 0 }),
        P('shelf', 380, 168, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', 390, 168, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', 400, 168, { w: 1.0, d: 8, h: 2.4, rot: 0 }),
        P('counter', 392, 182.2, { w: 10, d: 1.0, color: 0x35424e, top: 0x6fb6cc }), P('arc', 376, 180, { rot: 0, color: 0x30363e, scr: 0x3ee6ff }), P('arc', 376, 176, { rot: 0, color: 0x30363e, scr: 0xff3d81 }),
        P('box', 404, 154, { w: 1.8, h: 1.5, d: 1.8, color: 0xd9dee4 }), P('plant', 375, 136), P('plant', 406, 136),
      ],
    });
    LQ('dig_tool1', 'toolbox', 374.4, 178.0, 0); LQ('dig_tool2', 'toolbox', 408.4, 150.0, 0); LQ('dig_safe1', 'safe', 408.2, 152.0, 0); LQ('dig_file1', 'filecab', 374.4, 136.4, 0);
    LQ('dig_trash1', 'trash', 404, 183.6, 0.3); LQ('dig_mil1', 'military', 374.4, 158.0, 0.3); LQ('dig_med1', 'medcab', 408.4, 178.0, 0);
    NQ(392, 180.4, 0, 'stand', 'reception'); NQ(384, 162, 0.4); NQ(402, 152, Math.PI); NQ(390, 150, 0.2);

    // 16. 东岸公寓 D（24m）
    EB({
      x0: 372, z0: 206, x1: 410, z1: 256, h: 24, name: '东岸公寓 D', sub: 'EAST COAST RESIDENCES D', accent: '#ff9ad5', facade: 0x7d7686, doorSide: 'west', doorPos: 231, floorColor: 0x4a4452,
      props: [
        P('counter', 392, 210.2, { w: 8, d: 1.0, color: 0x4a3f52, top: 0xd9c8b0 }), P('desk', 380, 220, { rot: 0, color: 0x4a3f52 }), P('bed', 380, 250, { rot: 0 }), P('bed', 388, 250, { rot: 0 }),
        P('shelf', 408.4, 228, { w: 0.9, d: 6, h: 2.3, rot: 0 }), P('plant', 376, 212), P('plant', 406, 252), P('box', 402, 240, { w: 1.6, h: 1.4, d: 1.6, color: 0x8a6a4a }),
      ],
      roof: { props: [P('tank', 380, 222), P('ac', 402, 246, { w: 2.0, d: 1.6 })] },
    });
    LQ('apd_safe1', 'safe', 408.2, 252.0, 0); LQ('apd_drawer1', 'drawer', 380, 221.6, 0); LQ('apd_file1', 'filecab', 374.4, 212.0, 0);
    LQ('apd_trash1', 'trash', 404, 210.6, 0.4); LQ('apd_med1', 'medcab', 374.4, 244.0, 0); LQ('apd_tool1', 'toolbox', 408.4, 218.0, 0);
    NQ(392, 212.2, 0, 'stand', 'reception'); NQ(386, 228, 0.4); NQ(400, 240, Math.PI); NQ(384, 246, 0.6);

    // 17. 空地（东侧南端）
    addLot({ x0: 372, z0: 262, x1: 402, z1: 294, name: '东岸南空地', region: RG });

    // 18. 口袋公园（西侧最南端）
    pad(314, 274, 354, 304, 0x5c7d48, { grass: true, y: 0.016 });
    tree(320, 280, 1.0); tree(330, 294, 1.1); tree(344, 280, 0.95); tree(348, 298, 1.0); bench(326, 288, 0); bench(340, 288, 0);
    LQ('cbdp_trash1', 'trash', 352, 276, 0.3); NQ(334, 290, 0.4); NQ(344, 290, -0.4);

    // 东岸新城牌楼招牌
    sign('东岸金融新城', '#ffc23d', 10, 1.6, 'EAST COAST CBD · 金融大道', 350, 7.5, -308.4, 0);
    sign('东岸金融新城', '#ffc23d', 10, 1.6, 'EAST COAST CBD · 金融大道', 350, 7.5, 308.4, Math.PI);

    // 载具：金融大道 + 路边静态车
    m.vehicleSpawns.push(
      { id: 'cbd_suv', kind: 'suv', x: 365.8, z: -290, yaw: 0 }, { id: 'cbd_sports', kind: 'sports', x: 358.2, z: -60, yaw: Math.PI },
      { id: 'cbd_taxi', kind: 'taxi', x: 365.8, z: 60, yaw: 0 }, { id: 'cbd_van', kind: 'van', x: 358.2, z: 190, yaw: Math.PI },
      { id: 'cbd_pickup', kind: 'pickup', x: 365.8, z: 255, yaw: 0 },
    );
    m.staticCars.push(
      { kind: 'suv', x: 352.4, z: -226, yaw: Math.PI, color: 0x4a5a6a }, { kind: 'taxi', x: 371.6, z: -172, yaw: 0, color: 0xf2c94c },
      { kind: 'sports', x: 352.4, z: 86, yaw: Math.PI, color: 0x2a9d8f }, { kind: 'van', x: 371.6, z: 210, yaw: 0, color: 0xd8dbe2 },
    );
    // 行人路线（金融大道两侧人行道）
    WP.push(
      { pts: [[352.6, -306], [352.6, -150], [352.6, 10]], region: RG },
      { pts: [[352.6, 20], [352.6, 170], [352.6, 302]], region: RG },
      { pts: [[371.4, -306], [371.4, -170], [371.4, -30]], region: RG },
      { pts: [[371.4, 70], [371.4, 150], [371.4, 300]], region: RG },
    );
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ⑤ 南 · 南湾滨海度假区（z ∈ [310, 413]）
     ═══════════════════════════════════════════════════════════════════════ */
  {
    const RG = 'bay';
    const LQ = (id, kind, x, z, yaw = 0, y = 0.15) => L(id, kind, x, z, yaw, y, RG);
    const NQ = (x, z, yaw = 0, kind = 'stand', role) => N(x, z, yaw, kind, role);
    pad(-340, 310, 340, 413, 0x8d8a82);

    // 1. 南湾海景酒店（28m）
    EB({
      x0: -116, z0: 316, x1: -44, z1: 366, h: 28, name: '南湾海景酒店', sub: 'BAY VIEW HOTEL · 海景房', accent: '#3ee6ff', facade: 0xb9c6d0, doorSide: 'north', doorPos: -80, floorColor: 0x4c5058,
      props: [
        P('counter', -94, 320.4, { w: 10, d: 1.2, color: 0x35424e, top: 0x6fb6cc }), P('sofa', -66, 344, { w: 3.0, rot: Math.PI, color: 0x3a5a6a }), P('sofa', -60, 330, { w: 3.0, rot: -Math.PI / 2, color: 0x3a5a6a }),
        P('bed', -110, 356, { rot: 0 }), P('bed', -102, 356, { rot: 0 }), P('bed', -90, 356, { rot: 0 }), P('bed', -82, 356, { rot: 0 }), P('bed', -70, 356, { rot: 0 }),
        P('desk', -108, 338, { rot: Math.PI / 2, color: 0x3a4a52 }), P('shelf', -46.4, 344, { w: 0.9, d: 6, h: 2.4, rot: 0 }), P('plant', -48, 322), P('plant', -112, 322), P('box', -50, 360, { w: 1.8, h: 1.5, d: 1.8, color: 0x8a6a4a }),
      ],
      roof: { props: [P('tank', -100, 326), P('ac', -60, 358, { w: 2.2, d: 1.8 }), P('ac', -60, 326, { w: 2.2, d: 1.8 })], antenna: [-50, 326] },
    });
    LQ('bh_safe1', 'safe', -112.2, 322.0, 0); LQ('bh_safe2', 'safe', -46.6, 362.0, 0); LQ('bh_drawer1', 'drawer', -108, 339.6, 0);
    LQ('bh_file1', 'filecab', -112.4, 332.0, 0); LQ('bh_trash1', 'trash', -48, 364.4, 0.4); LQ('bh_med1', 'medcab', -60, 362.6, 0); LQ('bh_tool1', 'toolbox', -46.4, 350.0, 0);
    NQ(-80, 322.6, 0, 'stand', 'reception'); NQ(-70, 332, Math.PI); NQ(-56, 342, -0.6); NQ(-100, 346, 0.4); NQ(-64, 350, 1.2);

    // 2-4. 海景别墅 ×3（小进深度假屋）
    const villa = (id, x0, z0, x1, z1, name, accent) => {
      EB({
        x0, z0, x1, z1, h: 5, name, sub: 'BAY VILLA · 海景别墅', accent, facade: 0xd6cfc0, doorSide: 'north', doorPos: (x0 + x1) / 2, floorColor: 0x5a564e,
        props: [
          P('bed', x0 + 3.2, z1 - 3.0, { rot: 0 }), P('sofa', x1 - 3.6, z1 - 3.0, { w: 2.2, rot: Math.PI, color: 0x3a5a6a }),
          P('counter', (x0 + x1) / 2 + 2.5, z0 + 1.6, { w: 3.4, d: 0.9, color: 0x4a4034, top: 0xc9a25a }), P('plant', x1 - 1.4, z0 + 1.5),
        ],
      });
      LQ(id + '_safe1', 'safe', x1 - 1.2, z0 + 1.4, 0); LQ(id + '_drawer1', 'drawer', (x0 + x1) / 2 + 2.5, z0 + 2.3, 0); LQ(id + '_trash1', 'trash', x0 + 1.2, z0 + 1.3, 0.3);
      LQ(id + '_med1', 'medcab', x0 + 1.2, z1 - 1.2, 0); NQ((x0 + x1) / 2, z0 + 4.6, Math.PI, 'stand'); NQ(x1 - 2.6, z1 - 3.4, 0.4);
    };
    villa('bv1', -34, 316, -18, 330, '海景别墅 1', '#3ee6ff');
    villa('bv2', 16, 316, 32, 330, '海景别墅 2', '#7dffb0');
    villa('bv3', 44, 316, 60, 330, '海景别墅 3', '#ffd27a');

    // 5. 冲浪用品店（6m）
    EB({
      x0: 82, z0: 318, x1: 118, z1: 344, h: 6, name: '冲浪用品店', sub: 'SURF SHOP · 冲浪 / 潜水', accent: '#3ee6ff', facade: 0x8fc7d0, doorSide: 'north', doorPos: 100, floorColor: 0x4f5458,
      shop: LEGACY_SHOP['冲浪用品店'], shopStyle: { floor: 'linoleum', ceil: 'exposed', lamp: 'tube', light: 0xdff4ff },
      props: [
        P('shelf', 86.4, 332, { w: 1.0, d: 7, h: 2.4, rot: 0 }), P('shelf', 114.6, 332, { w: 1.0, d: 7, h: 2.4, rot: 0 }), P('counter', 100, 322.2, { w: 8, d: 1.0, color: 0x4a4034, top: 0xc9a25a }),
        P('surfRack', 93.5, 340.2, { rot: 0, w: 3.2, h: 2.3 }), P('surfRack', 106.5, 340.2, { rot: 0, w: 3.2, h: 2.3 }),
        P('wetsuitRack', 100, 342.4, { rot: Math.PI, w: 2.6, h: 2.0 }),
        P('displayCase', 88.5, 322.6, { w: 2.0, d: 0.6, h: 1.0, color: 0x0b3a52 }),
        P('mannequin', 111.2, 322.6, { color: 0x0ea5e9, pants: 0x1e3a5a }),
        P('cashReg', 102.4, 322.2, { y: 1.36, rot: Math.PI }),
        P('poster', 100, 341.6, { rot: Math.PI, y: 2.75, key: 'surf', w: 2.8, h: 0.85, title: '南湾冲浪用品店', text: ['冲浪板租售 · 潜水装备', '教练预约 · 防晒泳衣'], bg: '#06243a', accent: '#3ee6ff', emoji: '🏄' }),
        P('box', 92, 340, { w: 1.8, h: 1.6, d: 1.8, color: 0x3e6fa0 }), P('box', 108, 340, { w: 1.6, h: 1.4, d: 1.6, color: 0xff8a4a }), P('plant', 84, 320.5),
      ],
    });
    LQ('surf_safe1', 'safe', 116.2, 320.8, 0); LQ('surf_drawer1', 'drawer', 100, 323.8, 0); LQ('surf_tool1', 'toolbox', 84.4, 340.0, 0); LQ('surf_trash1', 'trash', 114, 342.0, 0.3); LQ('surf_med1', 'medcab', 84.4, 326.0, 0);
    NQ(100, 325.4, Math.PI, 'stand', 'reception'); NQ(92, 334, 0.4); NQ(108, 334, -0.4); NQ(97.0, 336.2, 0.8, 'stand', '冲浪教练'); NQ(111.4, 330.4, -0.9, 'stand', '潜水员'); NQ(103.2, 337.6, 2.4, 'stand', '买泳衣的游客');

    // 6. 海鲜餐厅（6.5m）
    EB({
      x0: 134, z0: 318, x1: 176, z1: 346, h: 6.5, name: '海鲜餐厅', sub: 'SEAFOOD · 南湾渔港', accent: '#ffb648', facade: 0xc9b79a, doorSide: 'north', doorPos: 155, floorColor: 0x51483c,
      shop: LEGACY_SHOP['海鲜餐厅'], shopStyle: { floor: 'plankOak', ceil: 'tin', lamp: 'pendant', light: 0xffd2a0 },
      props: [
        P('counter', 155, 322.4, { w: 12, d: 1.2, color: 0x5a4632, top: 0xd9a55a }), P('shelf', 136.6, 332, { w: 0.9, d: 6, h: 2.4, rot: 0 }),
        P('fishTub', 143.5, 340.5, { rot: 0, w: 2.2, d: 0.95, color: 0x1f4a5a }), P('fishTub', 148.6, 340.5, { rot: 0, w: 2.2, d: 0.95, color: 0x1f4a5a }),
        P('fishTub', 169.5, 340.5, { rot: 0, w: 2.2, d: 0.95, color: 0x1f4a5a }),
        P('crabCrate', 162.5, 341.2, { rot: 0 }), P('crabCrate', 165.2, 341.2, { rot: 0 }),
        P('stove', 171.6, 322.8, { rot: Math.PI, w: 2.4, d: 0.9 }),
        P('menuBoard', 155, 320.2, { rot: 0, y: 2.75, w: 4.2, h: 1.0, title: '南湾海鲜餐厅 · 时价', text: ['清蒸石斑 $88   蒜蓉龙虾 $128', '椒盐皮皮虾 $58   海鲜粥 $28'], bg: '#0a2630', accent: '#ffb648', emoji: '🦞' }),
        P('diningTable', 146.5, 331.5, { rot: 0, w: 1.15, color: 0x6a5032, stool: 0x1f6a7a }), P('diningTable', 154.0, 332.6, { rot: 0, w: 1.15, color: 0x6a5032, stool: 0x1f6a7a }),
        P('diningTable', 161.5, 331.5, { rot: 0, w: 1.15, color: 0x6a5032, stool: 0x1f6a7a }),
        P('cashReg', 158.0, 322.4, { y: 1.36, rot: Math.PI }),
        P('box', 142, 338, { w: 1.6, h: 0.9, d: 1.6, color: 0x9a7a4a }), P('box', 152, 338, { w: 1.6, h: 0.9, d: 1.6, color: 0x9a7a4a }), P('box', 162, 338, { w: 1.6, h: 0.9, d: 1.6, color: 0x9a7a4a }), P('box', 170, 338, { w: 1.6, h: 0.9, d: 1.6, color: 0x9a7a4a }),
        P('plant', 136, 320.5), P('plant', 174, 320.5),
      ],
    });
    LQ('rest_safe1', 'safe', 174.2, 320.8, 0); LQ('rest_drawer1', 'drawer', 155, 324.0, 0); LQ('rest_trash1', 'trash', 172, 343.8, 0.3); LQ('rest_tool1', 'toolbox', 136.4, 342.0, 0); LQ('rest_med1', 'medcab', 174.4, 326.0, 0);
    NQ(155, 327.0, Math.PI, 'stand', 'reception'); NQ(146, 332, 0.2); NQ(164, 331, -0.2); NQ(150, 336, Math.PI); NQ(153.2, 323.6, Math.PI, 'stand', '海鲜厨师'); NQ(145.2, 329.4, 0.6, 'stand', '食客'); NQ(160.2, 334.6, -0.5, 'stand', '渔民');

    // 7. 滨海便利店（5m）
    EB({
      x0: 196, z0: 318, x1: 222, z1: 336, h: 5, name: '滨海便利店', sub: '24H · 便利店', accent: '#ffd27a', facade: 0xb9b3a4, doorSide: 'north', doorPos: 209, floorColor: 0x4c4a44,
      shop: LEGACY_SHOP['滨海便利店'], shopStyle: { floor: 'tileCheck', ceil: 'panelBar', lamp: 'panel', light: 0xfff6e8 },
      props: [
        P('shelf', 199.0, 327, { w: 0.9, d: 6, h: 2.3, rot: 0 }), P('shelf', 219.0, 327, { w: 0.9, d: 6, h: 2.3, rot: 0 }), P('counter', 209, 321.6, { w: 6, d: 0.9, color: 0x4a4034, top: 0xc9a25a }),
        P('fridge', 202.4, 333.6, { rot: Math.PI, w: 1.3, d: 0.72, h: 2.05 }), P('fridge', 206.4, 333.6, { rot: Math.PI, w: 1.3, d: 0.72, h: 2.05 }),
        P('freezer', 213.0, 332.8, { rot: 0, w: 1.7, d: 0.85 }),
        P('waterCooler', 219.8, 321.2, { rot: Math.PI }),
        P('cashReg', 211.4, 321.6, { y: 1.36, rot: Math.PI }),
        P('poster', 209, 334.6, { rot: Math.PI, y: 2.65, key: 'bay24', w: 2.4, h: 0.85, title: '滨海便利店 · 24H', text: ['冰镇饮料 · 沙滩用品', '防晒霜 · 拖鞋 · 免费补给'], bg: '#3a2a08', accent: '#ffd27a', emoji: '🏖' }),
      ],
    });
    LQ('shop_safe1', 'safe', 220.2, 322.0, 0); LQ('shop_drawer1', 'drawer', 209, 323.2, 0); LQ('shop_trash1', 'trash', 218, 334.0, 0.3); LQ('shop_med1', 'medcab', 197.4, 333.0, 0); LQ('shop_tool1', 'toolbox', 197.4, 322.0, 0);
    NQ(209, 325.6, Math.PI, 'stand', 'reception'); NQ(204, 330, 0.4); NQ(207.6, 324.2, Math.PI, 'stand', '便利店收银员'); NQ(214.4, 328.4, -0.6, 'stand', '游客'); NQ(202.8, 330.6, 0.8, 'stand', '冲浪客');

    // 8. 南湾海洋馆（12m）
    EB({
      x0: 236, z0: 318, x1: 300, z1: 362, h: 12, name: '南湾海洋馆', sub: 'OCEANARIUM · 海洋馆', accent: '#4fd6ff', facade: 0x6f93a8, doorSide: 'north', doorPos: 268, floorColor: 0x2f4a5a,
      shop: LEGACY_SHOP['南湾海洋馆'],
      props: [
        P('counter', 252, 322.4, { w: 10, d: 1.2, color: 0x35424e, top: 0x6fb6cc }), P('counter', 288, 322.4, { w: 8, d: 1.2, color: 0x35424e, top: 0x6fb6cc }),
        P('shelf', 238.6, 340, { w: 0.9, d: 8, h: 2.5, rot: 0 }), P('shelf', 297.4, 340, { w: 0.9, d: 8, h: 2.5, rot: 0 }),
        P('screen', 268, 359.4, { w: 12, h: 2.4 }), P('sofa', 258, 346, { w: 3.0, rot: Math.PI, color: 0x2f5a6a }), P('sofa', 278, 346, { w: 3.0, rot: Math.PI, color: 0x2f5a6a }),
        P('box', 244, 352, { w: 2.2, h: 1.8, d: 2.2, color: 0x3e8fa0 }), P('box', 292, 352, { w: 2.0, h: 1.6, d: 2.0, color: 0x3e8fa0 }), P('plant', 240, 320.5), P('plant', 296, 320.5),
      ],
      roof: { props: [P('ac', 248, 352, { w: 2.4, d: 2.0 }), P('ac', 288, 352, { w: 2.4, d: 2.0 }), P('tank', 268, 352)] },
    });
    LQ('aq_safe1', 'safe', 298.2, 320.8, 0); LQ('aq_safe2', 'safe', 238.6, 358.6, 0); LQ('aq_drawer1', 'drawer', 252, 324.0, 0); LQ('aq_drawer2', 'drawer', 288, 324.0, 0);
    LQ('aq_file1', 'filecab', 238.4, 326.0, 0); LQ('aq_trash1', 'trash', 294, 360.4, 0.3); LQ('aq_med1', 'medcab', 298.4, 346.0, 0); LQ('aq_tool1', 'toolbox', 240, 358.0, 0.2); LQ('aq_mil1', 'military', 296, 358.4, -0.2);
    NQ(268, 326, Math.PI, 'stand', 'reception'); NQ(254, 334, 0.4); NQ(284, 334, -0.4); NQ(270, 348, 0.6); NQ(262, 354, Math.PI); NQ(280, 354, Math.PI);

    // 9. 摩天轮（R=22 · 轮心高 27m）
    ferrisWheel(-190, 372, 22, 27); st.landmarks++;
    // 10. 灯塔（南湾西南角海岸）
    lighthouse(-285, 448); st.landmarks++;
    // 11. 木栈桥 ×2 + 游艇
    pier(40, 428, 460, 3.6); pier(120, 428, 458, 3.6);
    boat(32, 477, 0.3, 0xe8ebee); boat(48, 480, -0.2, 0xd94a5a); boat(114, 476, 0.15, 0x3aa0d9); boat(128, 479, -0.3, 0xf2f4f7); boat(-40, 478, 0.4, 0xe8b93a);
    LQ('pier_trash1', 'trash', 38.6, 431.0, 0.3); LQ('pier_tool1', 'toolbox', 121.0, 430.4, 0.2); LQ('pier_mil1', 'military', 41.2, 458.0, 0.2); LQ('pier_mat1', 'matpile', 118.8, 456.4, 0.3);
    NQ(40, 434, Math.PI); NQ(120, 436, Math.PI); NQ(46, 448, 0.4);
    crate(36, 444, 1.2, 1.0, 0x8a7a4a); crate(43, 450, 1.4, 1.1, 0x8a7a4a); crate(116, 446, 1.2, 1.0, 0x8a7a4a);
    sign('南湾滨海度假区', '#3ee6ff', 10, 1.6, 'SOUTH BAY RESORT · 摩天轮 / 海洋馆 / 沙滩', -190, 9.0, 350.2, Math.PI);
    sign('南湾木栈桥', '#ffd27a', 5, 1.0, 'PIER · 游艇码头', 40, 3.4, 426.6, Math.PI);

    // 12. 沙滩排球场（沙地 + 网）
    pad(150, 372, 186, 404, 0xd9c592, { y: 0.018 });
    for (const zz of [378, 398]) { cyl(168, zz, 0.08, 0.1, 2.5, 1.25, matS(0xdfe3e8, { rough: 0.5, metal: 0.3 }), 6); m.addBox(167.85, 0, zz - 0.15, 168.15, 2.4, zz + 0.15, 'metal'); }
    box(168, 2.1, 388, 0.06, 0.7, 20, matS(0xe8ebee, { rough: 0.8 }));
    LQ('volley_trash1', 'trash', 184, 376, 0.3); NQ(162, 384, 0.2); NQ(176, 392, Math.PI);

    // 13. 沙滩伞 + 躺椅（海岸沙滩带）
    for (const [bx, bz, col] of [[-60, 436, 0xff6a4a], [0, 442, 0x3aa0d9], [58, 438, 0xffd27a], [182, 436, 0x4bbf7a], [248, 440, 0x9a6ad9], [-130, 440, 0xff8a4a]]) beachSet(bx, bz, 0.4, col);
    // 14. 空地
    addLot({ x0: -160, z0: 374, x1: -128, z1: 406, name: '南湾西空地', region: RG });

    // 15. 载具 + 行人路线
    m.vehicleSpawns.push(
      { id: 'bay_sports', kind: 'sports', x: 140, z: 314, yaw: Math.PI / 2 }, { id: 'bay_van', kind: 'van', x: -150, z: 314, yaw: Math.PI / 2 },
      { id: 'bay_pickup', kind: 'pickup', x: 255, z: 314, yaw: 0 }, { id: 'bay_taxi', kind: 'taxi', x: -74, z: 313.6, yaw: 0 },
    );
    m.staticCars.push(
      { kind: 'pickup', x: 200, z: 352, yaw: 0.3, color: 0x6b6f75 }, { kind: 'van', x: -62, z: 374, yaw: 0, color: 0xd8dbe2 },
      { kind: 'sports', x: 22, z: 372, yaw: Math.PI / 2, color: 0xff6a4a }, { kind: 'taxi', x: -100, z: 380, yaw: 0.1, color: 0xf2c94c },
    );
    WP.push(
      { pts: [[-300, 313], [-200, 313], [-120, 313]], region: RG },
      { pts: [[-30, 352], [40, 352], [120, 352]], region: RG },
      { pts: [[130, 364], [180, 364], [240, 364]], region: RG },
      { pts: [[-250, 384], [-230, 384], [-210, 384]], region: RG },
      { pts: [[70, 400], [110, 400], [140, 400]], region: RG },
    );
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ⑥ 西 · 奥体新城（x ∈ [-413, -310]）
     ═══════════════════════════════════════════════════════════════════════ */
  {
    const RG = 'sport';
    const LQ = (id, kind, x, z, yaw = 0, y = 0.15) => L(id, kind, x, z, yaw, y, RG);
    const NQ = (x, z, yaw = 0, kind = 'stand', role) => N(x, z, yaw, kind, role);
    pad(-413, -330, -310, 330, 0x8c8d91);
    pad(-408, -240, -312, -116, 0x9a9a96, { y: 0.014 });          // 体育场周边广场
    pad(-380, 176, -326, 232, 0x9a9a96, { y: 0.014 });            // 火炬广场

    // 1. 奥体中心体育场（椭圆碗 rx 46 × rz 40，中心 (-361,-178)）
    stadium(-361, -178, 46, 40); st.landmarks++;
    sign('奥体中心体育场', '#7dffb0', 10, 1.5, 'OLYMPIC STADIUM · 46000 SEATS', -361, 22.6, -134.6, 0);
    LQ('st_trash1', 'trash', -322, -140, 0.3); LQ('st_trash2', 'trash', -400, -222, 0.3); LQ('st_mil1', 'military', -398, -134, 0.3); LQ('st_tool1', 'toolbox', -320, -220, 0.3);
    NQ(-336, -142, 0.4); NQ(-386, -224, 2.6); NQ(-334, -200, 0.6);

    // 2. 奥体体育馆（22m）
    EB({
      x0: -409, z0: -110, x1: -365, z1: -62, h: 22, name: '奥体体育馆', sub: 'ARENA · 篮球 / 羽毛球', accent: '#ffc23d', facade: 0x8c97a3, doorSide: 'east', doorPos: -86, floorColor: 0x4a5058,
      props: [
        P('counter', -387, -106.4, { w: 10, d: 1.0, color: 0x35424e, top: 0x6fb6cc }), P('sofa', -400, -90, { w: 3.0, rot: Math.PI / 2, color: 0x3a4a5a }), P('sofa', -374, -90, { w: 3.0, rot: -Math.PI / 2, color: 0x3a4a5a }),
        P('box', -404, -66, { w: 2.0, h: 1.6, d: 2.0, color: 0xc9852e }), P('box', -398, -70, { w: 1.8, h: 1.4, d: 1.8, color: 0xc9852e }), P('box', -370, -102, { w: 1.8, h: 1.5, d: 1.8, color: 0x8a6a4a }),
        P('shelf', -406.6, -80, { w: 0.9, d: 6, h: 2.4, rot: 0 }), P('desk', -380, -68, { rot: 0, color: 0x2c343e }), P('plant', -368, -66),
      ],
      roof: { props: [P('ac', -400, -102, { w: 2.4, d: 2.0 }), P('ac', -376, -70, { w: 2.4, d: 2.0 })], antenna: [-370, -104] },
    });
    LQ('gym_safe1', 'safe', -367.4, -106.0, 0); LQ('gym_drawer1', 'drawer', -380, -69.6, 0); LQ('gym_file1', 'filecab', -406.6, -66.0, 0); LQ('gym_tool1', 'toolbox', -406.6, -98.0, 0);
    LQ('gym_trash1', 'trash', -368, -66.4, 0.3); LQ('gym_med1', 'medcab', -406.6, -72.0, 0); LQ('gym_mil1', 'military', -368.2, -92.0, -Math.PI / 2);
    NQ(-387, -104.4, 0, 'stand', 'reception'); NQ(-380, -86, 0.4); NQ(-394, -76, Math.PI); NQ(-372, -76, 0.8);

    // 3. 奥体游泳馆（15m · 室内泳池）
    EB({
      x0: -409, z0: -40, x1: -365, z1: 6, h: 15, name: '奥体游泳馆', sub: 'AQUATICS CENTER · 50m 泳池', accent: '#3ee6ff', facade: 0x7fa8c0, doorSide: 'east', doorPos: -17, floorColor: 0x3f5866,
      props: [
        P('counter', -387, -36.2, { w: 10, d: 1.0, color: 0x35424e, top: 0x6fb6cc }), P('sofa', -400, 0, { w: 3.0, rot: Math.PI / 2, color: 0x2f5a6a }),
        P('box', -402, -28, { w: 1.8, h: 1.4, d: 1.8, color: 0x3e8fa0 }), P('shelf', -406.6, -12, { w: 0.9, d: 5, h: 2.3, rot: 0 }), P('plant', -368, 2),
      ],
    });
    // 泳池（蓝色水面视觉，无碰撞：贴地）
    { const pool = new THREE.Mesh(new THREE.PlaneGeometry(26, 12), new THREE.MeshStandardMaterial({ color: 0x2fa6d6, roughness: 0.1, metalness: 0.5, emissive: 0x0d4a66, ei: 0.5 })); pool.rotation.x = -Math.PI / 2; pool.position.set(-390, 0.18, -10); g.add(pool); }
    LQ('pool_safe1', 'safe', -367.4, -36.0, 0); LQ('pool_drawer1', 'drawer', -387, -37.6, 0); LQ('pool_trash1', 'trash', -368, 2.4, 0.3); LQ('pool_med1', 'medcab', -406.6, 2.0, 0); LQ('pool_tool1', 'toolbox', -406.6, -18.0, 0);
    NQ(-387, -34.4, 0, 'stand', 'reception'); NQ(-382, -22, 0.4); NQ(-394, -4, Math.PI);

    // 4. 奥体媒体中心（30m）
    EB({
      x0: -409, z0: 28, x1: -365, z1: 76, h: 30, name: '奥体媒体中心', sub: 'MEDIA CENTER · 转播 / 新闻发布', accent: '#b86bff', facade: 0x8a90a0, doorSide: 'east', doorPos: 52, floorColor: 0x444a56, cornice: true,
      props: [
        P('counter', -387, 32.4, { w: 10, d: 1.0, color: 0x2e343c, top: 0xb86bff }), P('desk', -400, 42, { rot: 0, color: 0x2c343e }), P('desk', -390, 42, { rot: 0, color: 0x2c343e }), P('desk', -380, 42, { rot: 0, color: 0x2c343e }),
        P('desk', -400, 62, { rot: Math.PI, color: 0x2c343e }), P('desk', -390, 62, { rot: Math.PI, color: 0x2c343e }), P('desk', -380, 62, { rot: Math.PI, color: 0x2c343e }),
        P('screen', -387, 73.4, { w: 10, h: 2.4 }), P('shelf', -406.6, 56, { w: 0.9, d: 6, h: 2.4, rot: 0 }), P('plant', -368, 72),
      ],
      roof: { props: [P('ac', -400, 38, { w: 2.4, d: 2.0 }), P('ac', -376, 70, { w: 2.4, d: 2.0 })], antenna: [-370, 38] },
    });
    LQ('med_safe1', 'safe', -367.4, 72.0, 0); LQ('med_drawer1', 'drawer', -400, 43.6, 0); LQ('med_drawer2', 'drawer', -390, 43.6, 0); LQ('med_drawer3', 'drawer', -380, 60.4, 0);
    LQ('med_file1', 'filecab', -406.6, 72.0, 0); LQ('med_trash1', 'trash', -368, 34.0, 0.3); LQ('med_tool1', 'toolbox', -406.6, 34.0, 0);
    NQ(-387, 34.4, 0, 'stand', 'reception'); NQ(-390, 50, 0.4); NQ(-378, 34, Math.PI); NQ(-396, 68, 0.6);

    // 5. 运动员公寓（32m）
    EB({
      x0: -409, z0: 98, x1: -365, z1: 146, h: 32, name: '运动员公寓', sub: 'ATHLETES VILLAGE · 1F 大堂', accent: '#8fd3ff', facade: 0x6f7c86, doorSide: 'east', doorPos: 122, floorColor: 0x3d484e,
      props: [
        P('counter', -387, 102.4, { w: 8, d: 1.0, color: 0x3a4a52, top: 0xb9c8cc }), P('desk', -400, 112, { rot: 0, color: 0x3a4a52 }), P('desk', -398, 132, { rot: Math.PI / 2, color: 0x3a4a52 }),
        P('bed', -402, 140, { rot: 0 }), P('bed', -394, 140, { rot: 0 }), P('bed', -384, 140, { rot: 0 }), P('bed', -376, 140, { rot: 0 }),
        P('shelf', -406.6, 126, { w: 0.9, d: 6, h: 2.3, rot: 0 }), P('shelf', -367.4, 128, { w: 0.9, d: 6, h: 2.3, rot: 0 }), P('plant', -368, 102), P('box', -370, 110, { w: 1.6, h: 1.4, d: 1.6, color: 0x8a6a4a }),
      ],
      roof: { props: [P('tank', -400, 108), P('ac', -376, 138, { w: 2.0, d: 1.6 })] },
    });
    LQ('ath_safe1', 'safe', -367.4, 142.0, 0); LQ('ath_drawer1', 'drawer', -400, 113.6, 0); LQ('ath_drawer2', 'drawer', -396.6, 132, Math.PI / 2);
    LQ('ath_file1', 'filecab', -406.6, 112.0, 0); LQ('ath_trash1', 'trash', -368, 104.0, 0.3); LQ('ath_med1', 'medcab', -406.6, 140.0, 0); LQ('ath_tool1', 'toolbox', -367.4, 118.0, 0);
    NQ(-387, 104.4, 0, 'stand', 'reception'); NQ(-392, 120, 0.4); NQ(-376, 130, Math.PI); NQ(-388, 136, 0.6); NQ(-372, 112, 1.0);

    // 6. 全民健身中心（14m）
    EB({
      x0: -360, z0: -40, x1: -316, z1: 4, h: 14, name: '全民健身中心', sub: 'FITNESS CENTER · 健身房 / 球馆', accent: '#7dffb0', facade: 0x7f8f8a, doorSide: 'west', doorPos: -18, floorColor: 0x424a48,
      props: [
        P('counter', -338, -36.4, { w: 10, d: 1.0, color: 0x35424e, top: 0x62c8b8 }), P('box', -352, -28, { w: 2.0, h: 1.4, d: 1.2, color: 0x2f3a44 }), P('box', -346, -28, { w: 2.0, h: 1.4, d: 1.2, color: 0x2f3a44 }),
        P('box', -340, -28, { w: 2.0, h: 1.4, d: 1.2, color: 0x2f3a44 }), P('shelf', -358.6, -8, { w: 0.9, d: 6, h: 2.3, rot: 0 }),   // v2.8：原货架堵住西门（z −19..−13），南移 P('shelf', -318.6, -16, { w: 0.9, d: 6, h: 2.3, rot: 0 }),
        P('sofa', -334, 0, { w: 3.0, rot: 0, color: 0x3a4a5a }), P('plant', -320, -36), P('plant', -354, 0),
      ],
    });
    LQ('fit_safe1', 'safe', -318.2, -36.0, 0); LQ('fit_drawer1', 'drawer', -338, -38.0, 0); LQ('fit_file1', 'filecab', -358.6, -36.4, 0); LQ('fit_tool1', 'toolbox', -358.6, -4.0, 0);
    LQ('fit_trash1', 'trash', -320, 0.6, 0.3); LQ('fit_med1', 'medcab', -318.2, -24.0, 0); LQ('fit_mil1', 'military', -318.4, -6.0, -Math.PI / 2);
    NQ(-338, -34.4, 0, 'stand', 'reception'); NQ(-344, -14, 0.4); NQ(-330, -8, Math.PI); NQ(-350, 0, 0.4);

    // 7. 体育用品商城（18m）
    EB({
      x0: -360, z0: 26, x1: -316, z1: 86, h: 18, name: '体育用品商城', sub: 'SPORTS MALL · 装备 / 器材', accent: '#ff3d81', facade: 0xa9a0b8, doorSide: 'west', doorPos: 56, floorColor: 0x565064,
      props: [
        P('shelf', -352, 38, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', -340, 38, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', -328, 38, { w: 1.0, d: 8, h: 2.4, rot: 0 }),
        P('shelf', -352, 68, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', -340, 68, { w: 1.0, d: 8, h: 2.4, rot: 0 }), P('shelf', -328, 68, { w: 1.0, d: 8, h: 2.4, rot: 0 }),
        P('counter', -338, 82.2, { w: 10, d: 1.0, color: 0x5a4632, top: 0xd9a55a }), P('box', -334, 30, { w: 1.8, h: 1.5, d: 1.8, color: 0xff8fb0 }), P('box', -350, 30, { w: 1.6, h: 1.3, d: 1.6, color: 0xffd27a }),
        P('plant', -320, 82), P('plant', -320, 30), P('desk', -338, 50, { rot: 0, color: 0x3a3226 }),
      ],
    });
    LQ('sm_safe1', 'safe', -318.2, 82.0, 0); LQ('sm_safe2', 'safe', -358.2, 82.0, 0); LQ('sm_drawer1', 'drawer', -338, 51.6, 0); LQ('sm_tool1', 'toolbox', -358.4, 46.0, 0);
    LQ('sm_tool2', 'toolbox', -318.4, 62.0, 0); LQ('sm_trash1', 'trash', -322, 30.6, 0.3); LQ('sm_med1', 'medcab', -322, 74.0, 0);
    NQ(-338, 80.4, 0, 'stand', 'reception'); NQ(-344, 60, 0.4); NQ(-330, 48, Math.PI); NQ(-346, 76, 0.8);

    // 8. 奥林匹克火炬广场（火炬塔 + 树 + 长椅）
    { // 火炬塔
      const cx = -362, cz = 204;
      cyl(cx, cz, 2.6, 3.4, 1.2, 0.6, matS(0x8a8f96, { rough: 0.9 }), 16); m.addBox(cx - 2.8, 0, cz - 2.8, cx + 2.8, 1.2, cz + 2.8, 'concrete');
      cyl(cx, cz, 1.0, 1.7, 20, 11.2, matS(0xc9ced4, { rough: 0.5, metal: 0.3 }), 16);
      for (let i = 0; i < 3; i++) cyl(cx, cz, 1.74 - i * 0.22, 1.6 - i * 0.22, 0.5, 5 + i * 6, matS(0xc9a43a, { rough: 0.4, metal: 0.5 }), 16);
      cyl(cx, cz, 2.7, 1.1, 1.6, 22.0, matS(0xb84a2e, { rough: 0.6, metal: 0.3 }), 16);
      cone(cx, cz, 1.3, 3.4, 24.6, matS(0xffb020, { emissive: 0xff8a10, ei: 2.4 }), 10);
      cone(cx, cz, 0.7, 2.0, 26.0, matS(0xffe066, { emissive: 0xffd23a, ei: 2.6 }), 8);
    }
    bench(-384, 190, Math.PI / 2); bench(-340, 190, -Math.PI / 2); bench(-384, 220, Math.PI / 2); bench(-340, 220, -Math.PI / 2);
    tree(-380, 182, 1.0); tree(-342, 182, 1.0); tree(-380, 228, 1.0); tree(-342, 228, 1.0);
    sign('奥体新城', '#7dffb0', 10, 1.6, 'OLYMPIC NEW TOWN · 奥体中心 / 火炬广场', -360, 8.0, 300.6, Math.PI);
    LQ('oly_trash1', 'trash', -378, 198, 0.3); LQ('oly_tool1', 'toolbox', -346, 212, 0.3); NQ(-372, 208, 0.6); NQ(-352, 198, Math.PI);

    // 9. 空地
    addLot({ x0: -408, z0: 240, x1: -378, z1: 272, name: '奥体东空地', region: RG });

    // 10. 载具 + 行人路线
    m.vehicleSpawns.push(
      { id: 'spt_suv', kind: 'suv', x: -344, z: -232, yaw: Math.PI / 2 }, { id: 'spt_sports', kind: 'sports', x: -340, z: 118, yaw: 0 },
      { id: 'spt_van', kind: 'van', x: -340, z: 60, yaw: Math.PI }, { id: 'spt_pickup', kind: 'pickup', x: -340, z: 162, yaw: 0 },
    );
    m.staticCars.push(
      { kind: 'taxi', x: -336, z: -130, yaw: 0, color: 0xf2c94c }, { kind: 'suv', x: -334, z: 30, yaw: Math.PI, color: 0x4a5a6a },
      { kind: 'van', x: -360, z: 170, yaw: Math.PI / 2, color: 0xd8dbe2 },
    );
    WP.push(
      { pts: [[-342, -252], [-342, -190], [-342, -116]], region: RG },
      { pts: [[-342, -60], [-342, 10], [-342, 80]], region: RG },
      { pts: [[-342, 96], [-342, 150], [-342, 172]], region: RG },
      { pts: [[-372, 180], [-352, 180], [-332, 180]], region: RG },
    );
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ⑦ 四角：NE 风力发电场 / SE 渔人码头 / SW 生态湿地 / NW 旧采石场
     ═══════════════════════════════════════════════════════════════════════ */
  {
    const LQ = (rg, id, kind, x, z, yaw = 0) => L(id, kind, x, z, yaw, 0.15, rg);
    const NQ = (rg, x, z, yaw = 0, kind = 'stand', role) => N(x, z, yaw, kind, role);

    // — NE · 风力发电场 + 储能站（x 368..413, z -413..-330）
    {
      const RG = 'wind';
      pad(370, -411, 412, -332, 0x8a8f88);
      windTurbine(392, -352, 44); windTurbine(392, -390, 50); st.landmarks++;
      // 储能柜（集装箱式）
      m._container(378, -406, 5.2, 2.6, 2.5, 0x3a6b5a); m._container(378, -399, 5.2, 2.6, 2.5, 0x2f5a6a); m._container(378, -392, 5.2, 2.6, 2.5, 0x3a6b5a);
      EB({
        x0: 396, z0: -410, x1: 410, z1: -396, h: 4.2, name: '风电场运维站', sub: 'WIND FARM O&M', accent: '#7dffb0', facade: 0x8a948c, doorSide: 'west', doorPos: -403, floorColor: 0x3d4440,
        props: [P('counter', 402, -407.8, { w: 7, d: 0.9, color: 0x3a443e, top: 0x8fc7a8 }), P('desk', 406, -399, { rot: Math.PI / 2, color: 0x353c38 }), P('shelf', 409.2, -403, { w: 0.8, d: 3.4, h: 2.1, rot: 0 })],
      });
      LQ(RG, 'wf_safe1', 'safe', 408.4, -408.6, 0); LQ(RG, 'wf_drawer1', 'drawer', 406, -400.6, 0); LQ(RG, 'wf_tool1', 'toolbox', 397.4, -398.4, 0); LQ(RG, 'wf_trash1', 'trash', 397.6, -408.0, 0.3);
      LQ(RG, 'wf_mat1', 'matpile', 374.5, -394, 0.3); LQ(RG, 'wf_tool2', 'toolbox', 384, -341, 0.2); LQ(RG, 'wf_mil1', 'military', 387.6, -360.4, 0.1);
      NQ(RG, 402, -404.4, 0); NQ(RG, 390, -370, 0.4); NQ(RG, 384, -388, 0.8); NQ(RG, 395, -341, 0.6);
      sign('风力发电场', '#7dffb0', 7, 1.3, 'WIND FARM · 清洁能源', 392, 6.0, -334.6, 0);
    }

    // — SE · 渔人码头（x 368..413, z 330..413）
    {
      const RG = 'marina';
      pad(370, 332, 412, 411, 0x8d8880);
      EB({
        x0: 372, z0: 334, x1: 404, z1: 358, h: 6, name: '渔人码头海鲜市场', sub: 'FISH MARKET · 渔人码头', accent: '#3ee6ff', facade: 0x9a8f7a, doorSide: 'north', doorPos: 388, floorColor: 0x46413a,
        props: [P('counter', 388, 338.4, { w: 12, d: 1.2, color: 0x5a4632, top: 0xd9a55a }), P('shelf', 374.6, 348, { w: 0.9, d: 6, h: 2.3, rot: 0 }), P('box', 382, 352, { w: 1.8, h: 1.0, d: 1.8, color: 0x8a7a4a }), P('box', 396, 352, { w: 1.8, h: 1.0, d: 1.8, color: 0x8a7a4a })],
      });
      LQ(RG, 'fm_safe1', 'safe', 402.2, 336.4, 0); LQ(RG, 'fm_drawer1', 'drawer', 388, 339.8, 0); LQ(RG, 'fm_tool1', 'toolbox', 373.4, 355.0, 0); LQ(RG, 'fm_trash1', 'trash', 402, 355.6, 0.3); LQ(RG, 'fm_mat1', 'matpile', 398, 345, 0);
      NQ(RG, 388, 342.6, Math.PI); NQ(RG, 380, 348, 0.4); NQ(RG, 396, 348, -0.4);
      lighthouse(402, 398); st.landmarks++;
      pier(382, 428, 462, 4.0);
      boat(388, 478, 0.2, 0xe8ebee); boat(376, 480, -0.25, 0x3aa0d9);
      crate(376, 440, 1.3, 1.0, 0x8a7a4a); crate(388, 446, 1.2, 1.0, 0x8a7a4a); crate(384, 452, 1.4, 1.1, 0x8a7a4a);
      LQ(RG, 'mp_trash1', 'trash', 380, 436, 0.3); LQ(RG, 'mp_mil1', 'military', 386, 456, 0.2); LQ(RG, 'mp_tool1', 'toolbox', 383, 444, 0.4);
      NQ(RG, 382, 438, Math.PI); NQ(RG, 386, 450, 0.4);
      sign('渔人码头', '#3ee6ff', 7, 1.3, 'FISHERMAN\'S WHARF', 388, 8.2, 332.4, Math.PI);
    }

    // — SW · 生态湿地公园（x -413..-332, z 330..413）
    {
      const RG = 'wetland';
      pad(-412, 332, -368, 411, 0x5c7d48, { grass: true, y: 0.014 });
      pad(-366, 336, -332, 406, 0x5c7d48, { grass: true, y: 0.014 });
      // 池塘（椭圆形水面 + 汀步木栈道）
      const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 30), new THREE.MeshStandardMaterial({ color: 0x2f6f96, roughness: 0.12, metalness: 0.45, emissive: 0x0d2a3d, ei: 0.35 }));
      pond.rotation.x = -Math.PI / 2; pond.scale.set(15, 11, 1); pond.position.set(-390, 0.06, 378); g.add(pond);
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.97, 1.05, 30), matS(0x9a9a92, { rough: 0.9 })); rim.rotation.x = -Math.PI / 2; rim.scale.set(15, 11, 1); rim.position.set(-390, 0.07, 378); g.add(rim);
      plane(-412, 376.2, -368, 379.8, 0.07, matS(0x8a6a44, { rough: 0.95 }));
      for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, rr = 10.5 + rnd() * 3.5; cone(-390 + Math.cos(a) * rr * 1.25, 378 + Math.sin(a) * rr * 0.9, 0.16 + rnd() * 0.12, 1.0 + rnd() * 0.9, 0.5, matS(0x4c6a34, { rough: 1 }), 5); }
      [[-404, 360], [-378, 354], [-372, 392], [-406, 400], [-394, 350], [-378, 402]].forEach(([tx2, tz2], i) => tree(tx2, tz2, 0.95 + (i % 3) * 0.16));
      bench(-404, 374, Math.PI / 2); bench(-376, 382, -Math.PI / 2);
      birdTower(-391, 404); st.landmarks++;
      // 湿地科普馆（可进入）
      EB({
        x0: -410, z0: 334, x1: -392, z1: 350, h: 4.2, name: '湿地科普馆', sub: 'WETLAND VISITOR CENTER', accent: '#7dffb0', facade: 0x8a9484, doorSide: 'east', doorPos: 342, floorColor: 0x3d443c,
        props: [P('counter', -401, 337.4, { w: 7, d: 0.9, color: 0x3a443e, top: 0x8fc7a8 }), P('shelf', -392.8, 344.0, { w: 0.8, d: 3.4, h: 2.1, rot: 0 }), P('desk', -406, 346, { rot: 0, color: 0x353c38 })],
      });
      LQ(RG, 'wl_safe1', 'safe', -393.6, 335.4, 0); LQ(RG, 'wl_drawer1', 'drawer', -406, 347.6, 0); LQ(RG, 'wl_trash1', 'trash', -394.4, 347.6, 0.3); LQ(RG, 'wl_tool1', 'toolbox', -401, 349.2, 0);
      NQ(RG, -399, 342.6, 0); NQ(RG, -386, 372, 0.4); NQ(RG, -392, 398, Math.PI);
      LQ(RG, 'wl_mil1', 'military', -380, 388, 0.3);
      // 房车营地（静态房车 + 长椅）
      m.staticCars.push({ kind: 'van', x: -350, z: 350, yaw: 0.1, color: 0xd8dbe2 }, { kind: 'van', x: -348, z: 374, yaw: -0.15, color: 0xe8dcc0 });
      bench(-354, 362, 0); bench(-354, 390, 0); tree(-340, 344, 1.0); tree(-338, 392, 1.05); tree(-360, 398, 0.95);
      LQ(RG, 'wl_trash2', 'trash', -344, 366, 0.3); NQ(RG, -352, 382, 0.4);
      sign('生态湿地公园', '#7dffb0', 8, 1.3, 'WETLAND PARK · 观鸟塔', -352, 5.2, 334.4, Math.PI);
    }

    // — NW · 旧采石场（x -413..-330, z -413..-330）
    {
      const RG = 'quarry';
      pad(-412, -411, -332, -332, 0x9a9182);
      rock(-400, -396, 8); rock(-390, -404, 6); rock(-406, -382, 5); rock(-386, -374, 4.5); rock(-372, -400, 5); rock(-366, -388, 3.5);
      // 传送带（斜坡 + 支架）
      { const bm = matS(0x3a4048, { metal: 0.5, rough: 0.55 }); const bl = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 1.4), bm); bl.position.set(-384, 4.0, -386); bl.rotation.z = 0.32; bl.rotation.y = 0.5; bl.castShadow = true; g.add(bl);
        for (const [px, py, pz] of [[-391, 1.6, -390], [-384, 3.4, -386], [-377, 5.2, -382]]) { box(px, py, pz, 0.3, py * 2, 0.3, bm); } m.addBox(-392, 0, -391, -376, 3.2, -380, 'metal'); }
      // 采石场办公楼（可进入）
      EB({
        x0: -410, z0: -368, x1: -392, z1: -352, h: 4.5, name: '采石场办公楼', sub: 'QUARRY OFFICE · 旧采石场', accent: '#ffd27a', facade: 0x8f8878, doorSide: 'east', doorPos: -360, floorColor: 0x413d36,
        props: [P('counter', -401, -364.6, { w: 7, d: 0.9, color: 0x4a4438, top: 0xc9b27a }), P('desk', -398, -357, { rot: Math.PI / 2, color: 0x3a352c }), P('box', -407, -356, { w: 1.4, h: 1.1, d: 1.2, color: 0x6a6458 })],
      });
      LQ(RG, 'qy_safe1', 'safe', -393.6, -366.0, 0); LQ(RG, 'qy_drawer1', 'drawer', -398, -358.6, 0); LQ(RG, 'qy_trash1', 'trash', -394.4, -353.4, 0.3); LQ(RG, 'qy_tool1', 'toolbox', -401, -352.8, 0); LQ(RG, 'qy_mat1', 'matpile', -405, -366, 0);
      NQ(RG, -399, -360.4, 0); NQ(RG, -376, -370, 0.6); NQ(RG, -396, -384, Math.PI);
      // 矿用卡车 + 砂石堆
      m.staticCars.push({ kind: 'pickup', x: -352, z: -392, yaw: 0.4, color: 0xd9a441 }, { kind: 'van', x: -346, z: -362, yaw: 0.1, color: 0x6a6f75 });
      for (const [sx2, sz2, s2] of [[-356, -402, 2.4], [-362, -384, 2.0], [-344, -404, 2.6]]) { const pile = cone(sx2, sz2, s2, s2 * 0.9, s2 * 0.42, matS(0x9a8f76, { rough: 1 }), 9); m.addBox(sx2 - s2 * 0.6, 0, sz2 - s2 * 0.6, sx2 + s2 * 0.6, s2 * 0.5, sz2 + s2 * 0.6, 'sand'); }
      crate(-360, -352, 1.4, 1.1, 0x8a7a4a); crate(-366, -356, 1.2, 1.0, 0x8a7a4a);
      LQ(RG, 'qy_trash2', 'trash', -358, -360, 0.3); LQ(RG, 'qy_mil1', 'military', -372, -356, 0.3); LQ(RG, 'qy_tool2', 'toolbox', -348, -380, 0.3);
      sign('旧采石场', '#ffd27a', 7, 1.3, 'OLD QUARRY · 禁止靠近', -372, 5.4, -334.6, 0);
    }
  }

  /* ═════════════ ⑧ 新城区三环外的人行道（环岛路肩） ═════════════ */
  WP.push(
    { pts: [[-330, -431], [-120, -431], [90, -431]], region: 'airport' },
    { pts: [[120, -431], [240, -431], [330, -431]], region: 'airport' },
    { pts: [[-330, 431], [-120, 431], [-40, 431]], region: 'bay' },
    { pts: [[40, 431], [220, 431], [330, 431]], region: 'bay' },
    { pts: [[-431, -320], [-431, -160], [-431, -20]], region: 'sport' },
    { pts: [[-431, 20], [-431, 180], [-431, 320]], region: 'sport' },
    { pts: [[431, -320], [431, -160], [431, 20]], region: 'cbd' },
    { pts: [[431, 60], [431, 200], [431, 320]], region: 'cbd' },
  );

  /* ═════════════ ⑨ 三环 / 放射高速延长段的荒野点缀 + 粗粝污渍 ═════════════ */
  {
    const inBelt = (x, z) => { const ax = Math.abs(x), az = Math.abs(z); return ax > 306 || az > 306; };
    // 地标保护圈（x, z, 半径）：不在摩天轮 / 体育场 / 电视塔 / 客机 / 喷泉 / 灯塔 等景观点上堆大石头
    const KEEP = [[-190, 372, 40], [-361, -178, 56], [391, 104, 24], [391, 18, 22], [205, -366, 36], [22, -360, 24], [-285, 448, 24], [402, 398, 24],
      [-362, 204, 24], [-391, 404, 18], [-390, 378, 24], [388, 446, 16], [40, 446, 16], [120, 444, 16], [-55, -340, 30], [388, 346, 18], [-401, 342, 16], [-401, -360, 16], [-361, -86, 26], [-361, 50, 26], [362, -284, 30], [362, 0, 26], [362, 160, 30], [-80, 340, 28], [260, 340, 26]];
    const nearKeep = (x, z) => { for (const [kx, kz, kr] of KEEP) { const dx = x - kx, dz = z - kz; if (dx * dx + dz * dz < kr * kr) return true; } return false; };
    let placed = 0, guard = 0;
    while (placed < 54 && guard++ < 1600) {
      const x = (rnd() * 2 - 1) * 462, z = (rnd() * 2 - 1) * 462;
      if (!inBelt(x, z)) continue;
      if (!m.inIsland(x, z, 8)) continue;
      const roadHit = Math.abs(Math.abs(x) - 420) < 11 || Math.abs(Math.abs(z) - 420) < 11 || Math.abs(x) < 11 || Math.abs(z) < 11 || Math.abs(x - 362) < 10;
      if (roadHit || nearKeep(x, z)) continue;
      let hit = false; for (const c of m.colliders) { if (x > c.minX - 3 && x < c.maxX + 3 && z > c.minZ - 3 && z < c.maxZ + 3 && c.maxY > 0.05) { hit = true; break; } }
      if (hit) continue;
      if (rnd() < 0.3) rock(x, z, 1.4 + rnd() * 1.6); else tree(x, z, 0.85 + rnd() * 0.45, rnd() < 0.3);
      placed++;
    }
    const stainMat = new THREE.MeshBasicMaterial({ color: 0x1c1a16, transparent: true, opacity: 0.32, depthWrite: false });
    const stainGeo = new THREE.CircleGeometry(1, 12);
    let n = 0; guard = 0;
    while (n < 90 && guard++ < 1500) {
      const x = (rnd() * 2 - 1) * 460, z = (rnd() * 2 - 1) * 460;
      if (!inBelt(x, z) || !m.inIsland(x, z, 6)) continue;
      if (Math.abs(Math.abs(x) - 420) < 9 || Math.abs(Math.abs(z) - 420) < 9 || Math.abs(x) < 9 || Math.abs(z) < 9) continue;
      if (nearKeep(x, z)) continue;
      let hit = false; for (const c of m.colliders) { if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ && c.maxY > 0.05) { hit = true; break; } }
      if (hit) continue;
      const r = 0.8 + rnd() * 2.0;
      const q = new THREE.Mesh(stainGeo, stainMat); q.rotation.x = -Math.PI / 2; q.scale.set(r, r * (0.6 + rnd() * 0.5), 1); q.position.set(x, 0.018 + n * 0.00002, z); g.add(q); n++;
    }
    const rubA = matS(0x77726a, { rough: 1 }), rubB = matS(0x5f5a52, { rough: 1 }), weed = matS(0x4c5a34, { rough: 1 });
    let nr = 0; guard = 0;
    while (nr < 60 && guard++ < 1600) {
      const x = (rnd() * 2 - 1) * 458, z = (rnd() * 2 - 1) * 458;
      if (!inBelt(x, z) || !m.inIsland(x, z, 10)) continue;
      if (Math.abs(Math.abs(x) - 420) < 10 || Math.abs(Math.abs(z) - 420) < 10 || Math.abs(x) < 10 || Math.abs(z) < 10) continue;
      if (nearKeep(x, z)) continue;
      let hit = false; for (const c of m.colliders) { if (x > c.minX - 1 && x < c.maxX + 1 && z > c.minZ - 1 && z < c.maxZ + 1 && c.maxY > 0.05) { hit = true; break; } }
      if (hit) continue;
      if (rnd() < 0.55) { const k = 2 + (rnd() * 4 | 0); for (let i = 0; i < k; i++) box(x + (rnd() - 0.5) * 1.3, 0.06 + rnd() * 0.1, z + (rnd() - 0.5) * 1.3, 0.2 + rnd() * 0.3, 0.12 + rnd() * 0.16, 0.2 + rnd() * 0.28, rnd() < 0.5 ? rubA : rubB, rnd() * 3.14); }
      else { for (let i = 0; i < 3; i++) cone(x + (rnd() - 0.5) * 0.5, z + (rnd() - 0.5) * 0.5, 0.16 + rnd() * 0.1, 0.35 + rnd() * 0.3, 0.18, weed, 5); }
      nr++;
    }
  }

  /* ═════════════ ⑩ 路网节点：三环 + 金融大道（供警车 / 巡警寻路） ═════════════ */
  {
    const net = m.roadNet;
    if (net) {
      const key = (x, z) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
      const idx = new Map(); net.nodes.forEach((n, i) => idx.set(key(n.x, n.z), i));
      const add = (x, z) => { const k = key(x, z); if (idx.has(k)) return idx.get(k); const i = net.nodes.length; net.nodes.push({ x, z }); net.adj.push([]); idx.set(k, i); return i; };
      const link = (a, b) => { if (a === b || net.adj[a].includes(b)) return; net.adj[a].push(b); net.adj[b].push(a); };
      // 三环：(-420,-420) → (0,-420) → (362,-420) → (420,-420) → (420,0) → (420,420) → (362,420) → (0,420) → (-420,420) → (-420,0) → 回到起点
      const ring = [[-420, -420], [0, -420], [362, -420], [420, -420], [420, 0], [420, 420], [362, 420], [0, 420], [-420, 420], [-420, 0]];
      const ringIds = ring.map(([x, z]) => add(x, z));
      for (let i = 0; i < ringIds.length; i++) link(ringIds[i], ringIds[(i + 1) % ringIds.length]);
      // 放射高速：旧外环（±300）→ 三环
      link(add(0, -300), add(0, -420)); link(add(0, 300), add(0, 420)); link(add(-300, 0), add(-420, 0)); link(add(300, 0), add(420, 0));
      // 东岸金融大道
      const av = [[362, -420], [362, -200], [362, 0], [362, 200], [362, 420]].map(([x, z]) => add(x, z));
      for (let i = 0; i + 1 < av.length; i++) link(av[i], av[i + 1]);
      st.roadNodes = net.nodes.length;
    }
  }

  /* ═════════════ 统计 ═════════════ */
  st.eb = m.lootSpots ? 0 : 0;
  st.loot = m.lootSpots.length - lootBefore;
  st.npc = m.npcSpots.length - npcBefore;
  st.vehicles = m.vehicleSpawns.length - vehBefore;
  st.staticCars = m.staticCars.length - carBefore;
  st.walkPaths = WP.length;
  m.expansionStats = st;
}