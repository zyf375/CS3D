// v2.9：城市车队扩充（fleet.js）
// ① 新车型：城市公交「12 路」(bus · 10.4m 长) / 厢式货车「疾风」(truck · 6.6m 长) —— 模型见 vehicles.js
// ② 自动选址：沿 roadNet 的每条道路边取中点 / 偏置点做候选，用空间哈希做「车体 OBB 采样 × 地面碰撞盒」检测，
//    保证不压碰撞盒（建筑 / 围墙 / 路灯 / 围挡）、不叠已有载具（vehicleSpawns / staticCars）、不出岛。
//    目标：2 辆公交 + 3 辆货车 + 10 辆其它车（suv/pickup/van/taxi/sports），合计新增 15 辆可驾驶载具。
import { VEHICLE_SPECS } from './vehicles.js';

export function buildFleet(m) {
  const net = m.roadNet;
  if (!net || !net.nodes || !net.adj) return null;
  const CELL = 8, OFF = 8192;
  const ckey = (cx, cz) => (cx + OFF) * 20000 + (cz + OFF);
  // 地面碰撞盒按 8m 网格分桶（只关心 y∈[0.45, 2.6] 的阻挡物：路缘石/矮台阶不算）
  const grid = new Map();
  for (const b of m.colliders) {
    if (b.maxY < 0.45 || b.minY > 2.6) continue;
    if (b.maxX - b.minX > 60 || b.maxZ - b.minZ > 60) continue;      // 大地板/大基底忽略（它们不是阻挡物）
    const x0 = Math.floor(b.minX / CELL), x1 = Math.floor(b.maxX / CELL);
    const z0 = Math.floor(b.minZ / CELL), z1 = Math.floor(b.maxZ / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const k = ckey(cx, cz); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(b);
    }
  }
  const taken = [];
  for (const s of m.vehicleSpawns) taken.push({ x: s.x, z: s.z, r: 3.0 + Math.hypot(VEHICLE_SPECS[s.kind]?.hz || 2, VEHICLE_SPECS[s.kind]?.hx || 1) * 0.5 });
  for (const s of m.staticCars) taken.push({ x: s.x, z: s.z, r: 2.6 });
  const island = m.island || { half: 470, r: 128 };
  const sdf = (m.islandSDF) ? m.islandSDF : (x, z) => {
    const qx = Math.abs(x) - (island.half - island.r), qz = Math.abs(z) - (island.half - island.r);
    const ox = Math.max(qx, 0), oz = Math.max(qz, 0);
    return Math.hypot(ox, oz) + Math.min(Math.max(qx, qz), 0) - island.r;
  };
  const inIsland = (x, z) => sdf(x, z);
  // 车体（OBB）是否停得下：沿车身长/宽每 1.0m 取一个采样点，采样点不得落入任何地面碰撞盒，也不得贴近其它车
  const fits = (x, z, yaw, hx, hz, pad = 0.45) => {
    if (inIsland(x, z) > -12) return false;   // v4.4：新岛岸线缓冲固定 12m
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const wx = hx + pad, wz = hz + pad;
    const nx = Math.max(1, Math.ceil(wx * 2 / 1.0)), nz = Math.max(1, Math.ceil(wz * 2 / 1.0));
    const rr = Math.hypot(wx, wz);
    for (const t of taken) if (Math.hypot(t.x - x, t.z - z) < rr * 0.72 + t.r) return false;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const lx = -wx + (2 * wx) * i / nx, lz = -wz + (2 * wz) * j / nz;
      const px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
      const bucket = grid.get(ckey(Math.floor(px / CELL), Math.floor(pz / CELL)));
      if (!bucket) continue;
      for (const b of bucket) if (px > b.minX - 0.05 && px < b.maxX + 0.05 && pz > b.minZ - 0.05 && pz < b.maxZ + 0.05) return false;
    }
    return true;
  };
  // 收集所有无向边（去重）
  const edges = [];
  const seen = new Set();
  for (let i = 0; i < net.adj.length; i++) for (const j of net.adj[i]) {
    if (j <= i) continue;
    const k = i * 100000 + j; if (seen.has(k)) continue; seen.add(k);
    const a = net.nodes[i], b = net.nodes[j];
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    if (len < 10) continue;
    edges.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, dx: dx / len, dz: dz / len, len, yaw: Math.atan2(dx, dz) });
  }
  // 目标车单：长车先挑（公交只停在 ≥ 26m 的直路上，货车 ≥ 18m）
  const WANT = ['bus', 'bus', 'truck', 'truck', 'truck', 'suv', 'pickup', 'van', 'taxi', 'sports', 'suv', 'pickup', 'taxi', 'van', 'sports'];
  const LOG = { bus: 'city_bus_', truck: 'city_truck_', suv: 'city_suv_', pickup: 'city_pickup_', van: 'city_van_', taxi: 'city_taxi_', sports: 'city_sports_' };
  const cnt = {}, added = [];
  const TS = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74];
  // 候选边排序：按长度从长到短（长直路优先停大车）
  const sorted = edges.slice().sort((p, q) => q.len - p.len);
  const usedEdges = new Set();
  for (const kind of WANT) {
    const spec = VEHICLE_SPECS[kind]; if (!spec) continue;
    const minLen = kind === 'bus' ? 26 : kind === 'truck' ? 18 : 12;
    let placed = null;
    // 先试未用过的边，再试已用过的边（同一段长路可停两辆）
    for (const pass of [0, 1]) {
      for (let ei = 0; ei < sorted.length && !placed; ei++) {
        const e = sorted[ei];
        if (e.len < minLen) break;                    // 已按长度降序，后面只会更短
        const ek = e.ax + ',' + e.az + '-' + e.bx + ',' + e.bz;
        if (pass === 0 && usedEdges.has(ek)) continue;
        for (const t of TS) {
          const x = e.ax + e.dx * e.len * t, z = e.az + e.dz * e.len * t;
          // 车头方向：沿边方向（反向等价，统一取边方向）
          if (!fits(x, z, e.yaw, spec.hx, spec.hz)) continue;
          placed = { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, yaw: +e.yaw.toFixed(4), ek };
          break;
        }
      }
      if (placed) break;
    }
    if (!placed) continue;
    cnt[kind] = (cnt[kind] || 0) + 1;
    const id = (LOG[kind] || 'city_') + cnt[kind];
    m.vehicleSpawns.push({ id, kind, x: placed.x, z: placed.z, yaw: placed.yaw, v29: true });
    taken.push({ x: placed.x, z: placed.z, r: 2.6 });
    usedEdges.add(placed.ek);
    added.push({ id, kind, x: placed.x, z: placed.z });
  }
  const stats = { added: added.length, byKind: cnt, list: added };
  return stats;
}