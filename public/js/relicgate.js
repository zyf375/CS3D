// v4.61 远古遗迹封印门 · 三把远古古钥 —— 不能再从楼梯/升降机白嫖下 B4 了
//   · 三把古钥散落在通往地底的三层：青铜古钥（B1 东地下街）· 符文古钥（B2 中央站厅）· 黑曜古钥（B3 泵房）
//   · 每把古钥立在石质拾取台上（漂浮发光 + 旋转 + 雷达金点），走近按 F 拾取
//   · B3 泵房东侧「通往 B4 的楼梯门」被一扇符文封印石门堵死（有碰撞），门上 3 个钥槽随拾取逐一点亮
//   · 集齐 3 把后按 F：三钥嵌入钥槽 → 石门下沉开启（移走碰撞）→ 楼梯才走得下去；否则提示还缺哪几把
//   · B3 泵房东侧走廊尽头的「远古遗迹 · 升降机」（lift_b3b4）同步被封印：未集齐三钥不能乘梯下 B4（可乘梯上行）
//   · 故事模式第四章新增收集三钥目标，第五章起 / 寻墓模式自动解除封印；存档记录拾取与开门状态
import * as THREE from 'three';

export const KEYS = [
  { id: 'k1', name: '青铜古钥', place: 'B1 · 东地下街', color: 0xffc23d, x: 50.5, y: -4.0, z: 12.4 },
  { id: 'k2', name: '符文古钥', place: 'B2 · 中央站厅', color: 0x3ee6ff, x: 5.6, y: -10.0, z: 12.0 },
  { id: 'k3', name: '黑曜古钥', place: 'B3 · 泵房', color: 0xb07bff, x: 56.2, y: -16.0, z: 12.6 },
];

// 封印石门：堵在 B3 泵房东墙通往 B4 楼梯的门洞（门洞 z 14.2..17.4，顶平台 x 64..65.4）
export const GATE = {
  id: 'relic_gate',
  name: '远古遗迹 · 封印石门',
  x: 64.58, y: -16.0, z: 15.8,
  x0: 64.2, x1: 64.96, z0: 14.15, z1: 17.45, h: 2.9,
  ix: 63.5, iz: 15.8, r: 2.9,
};

const KN = 3;   // 需要 3 把

function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

export function createRelicGate({ map, scene, player, hud, sfx, effects, G }) {
  const root = new THREE.Group(); root.name = 'relicgate'; scene.add(root);
  const notify = (text, cls = '') => { if (hud && hud.notify) hud.notify(text, cls); };
  const play = (n, o = {}) => { if (sfx && sfx.play) sfx.play(n, o); };

  /* ── 材质 ── */
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4b4640, roughness: 0.92, metalness: 0.08 });
  const stoneDark = new THREE.MeshStandardMaterial({ color: 0x2d2a26, roughness: 0.95, metalness: 0.05 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x8c7a4e, roughness: 0.45, metalness: 0.85, emissive: 0x3a2a08, emissiveIntensity: 0.5 });
  const glowG = new THREE.MeshBasicMaterial({ color: 0xff8a3a, toneMapped: false });

  /* ── 放置合法性（不与现有碰撞盒重叠） ── */
  const cols = map.colliders || [];
  const fits = (x, z, y, r) => {
    for (const b of cols) {
      if (b.maxY <= y + 0.15 || b.minY >= y + 1.4) continue;
      if (x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ) return false;
    }
    return true;
  };

  /* ── ① 古钥拾取台 + 漂浮钥匙 ── */
  const keys = [];
  const _placed = [];
  for (const def of KEYS) {
    let px = def.x, pz = def.z, moved = 0, ok = fits(px, pz, def.y, 0.62);
    if (!ok) {
      outer: for (const rr of [0.8, 1.4, 2.0, 2.6, 3.2, 4.0]) {
        for (let a = 0; a < 12; a++) {
          const ang = a / 12 * Math.PI * 2, tx = def.x + Math.cos(ang) * rr, tz = def.z + Math.sin(ang) * rr;
          if (fits(tx, tz, def.y, 0.62) && _placed.every(p => Math.hypot(p.x - tx, p.z - tz) > 1.6)) { px = tx; pz = tz; moved = rr; ok = true; break outer; }
        }
      }
    }
    _placed.push({ x: px, z: pz });

    const grp = new THREE.Group(); grp.name = 'relickey_' + def.id;
    grp.position.set(px, def.y, pz);
    // 石台（底座 + 柱身 + 台面 + 发光环）
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.7), stoneDark); base.position.y = 0.08; grp.add(base);
    const col2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.72, 8), stoneMat); col2.position.y = 0.52; grp.add(col2);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.56), stoneDark); top.position.y = 0.93; grp.add(top);
    const ringMat = new THREE.MeshBasicMaterial({ color: def.color, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 8, 24), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 1.0; grp.add(ring);
    // 漂浮的钥匙（钥匙环 + 匙杆 + 匙齿），整体泛光
    const keyMat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.28, metalness: 0.9, emissive: def.color, emissiveIntensity: 0.75 });
    const kg = new THREE.Group();
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.028, 8, 18), keyMat); bow.position.y = 0.18; kg.add(bow);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.34, 8), keyMat); shaft.position.y = -0.09; kg.add(shaft);
    for (const [ty, tw] of [[-0.21, 0.085], [-0.15, 0.06]]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.036, tw), keyMat); t.position.set(0, ty, tw / 2); kg.add(t); }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 6, 20), new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.55, toneMapped: false })); halo.rotation.x = Math.PI / 2; halo.position.y = 1.42; kg.add(halo);
    kg.position.y = 1.42; kg.rotation.y = 0.6;
    grp.add(kg);
    root.add(grp);
    // 台座碰撞（小，不挡路）
    const box = map.addBox(px - 0.35, def.y, pz - 0.35, px + 0.35, def.y + 1.0, pz + 0.35, 'stone');
    keys.push({ ...def, x: px, z: pz, moved, taken: false, grp, kg, ring, ringMat, box, halo });
  }

  /* ── ② 封印石门（堵住泵房东侧楼梯口） ── */
  const door = { open: false, anim: 0, openT: 0, box: null, grp: null, gems: [], socketMats: [] };
  {
    const g = new THREE.Group(); g.name = 'relicgate_door';
    g.position.set(GATE.x, GATE.y, GATE.z);
    const W = GATE.z1 - GATE.z0;            // 沿 z 宽 3.3
    const T = GATE.x1 - GATE.x0;            // 沿 x 厚 0.76
    const H = GATE.h;                        // 高 2.9
    // 主石板（左右门扇各一块，中间一道缝）
    for (const sz of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(T, H, W / 2 - 0.03), stoneMat);
      slab.position.set(0, H / 2, sz * (W / 4 + 0.015)); g.add(slab);
      // 横向金属箍
      for (const yy of [0.5, 1.5, 2.45]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(T + 0.06, 0.12, W / 2 - 0.1), stoneDark);
        band.position.set(0, yy, sz * (W / 4 + 0.015)); g.add(band);
      }
    }
    // 外框（门楣 + 两侧门柱，深色 + 橙色发光条）
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(T + 0.16, 0.22, W + 0.2), stoneDark); lintel.position.set(0, H + 0.06, 0); g.add(lintel);
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(T + 0.12, H, 0.18), stoneDark); post.position.set(0, H / 2, sz * (W / 2 + 0.04)); g.add(post);
    }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, W - 0.3), glowG); strip.position.set(-(T / 2 + 0.03), H - 0.06, 0); g.add(strip);
    // 中央徽记（发光圆环 + 瞳孔）
    const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 28), new THREE.MeshBasicMaterial({ color: 0xb07bff, toneMapped: false }));
    emblem.rotation.y = Math.PI / 2; emblem.position.set(-(T / 2 + 0.04), 1.62, 0); g.add(emblem);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: 0x3ee6ff, toneMapped: false }));
    core.rotation.y = -Math.PI / 2; core.position.set(-(T / 2 + 0.045), 1.62, 0); g.add(core);
    // 三个钥槽（沿 z 排在门面，对应三把古钥：青铜 / 符文 / 黑曜）
    keys.forEach((k, i) => {
      const zz = (i - 1) * 0.86;
      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 14), stoneDark);
      sock.rotation.z = Math.PI / 2; sock.position.set(-(T / 2 + 0.03), 0.82, zz); g.add(sock);
      const gemMat = new THREE.MeshBasicMaterial({ color: 0x3a3a3a, toneMapped: false });
      const gem = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), gemMat);
      gem.rotation.y = -Math.PI / 2; gem.position.set(-(T / 2 + 0.068), 0.82, zz); g.add(gem);
      door.gems.push(gem); door.socketMats.push(gemMat);
    });
    root.add(g);
    door.grp = g;
    door.strip = strip; door.emblem = emblem; door.core = core; door.width = W;
    // 碰撞（封死门洞）
    door.box = map.addBox(GATE.x0, GATE.y, GATE.z0, GATE.x1, GATE.y + GATE.h, GATE.z1, 'stone');
  }

  /* ── 状态 ── */
  const S = {
    keys, door, unlocked: false, near: null, nearKind: '', stats: { collected: 0, doors: 0, denied: 0 },
    root,
  };

  const count = () => keys.reduce((n, k) => n + (k.taken ? 1 : 0), 0);
  const remaining = () => keys.filter(k => !k.taken).map(k => k.name);

  function syncSockets() {
    keys.forEach((k, i) => {
      const m = door.socketMats[i]; if (!m) return;
      m.color.setHex(k.taken ? k.color : 0x33322f);
    });
  }

  // 嵌入钥槽后刷新（拾取时调用）
  function refreshSlotFx(k) {
    if (G && G.effects && G.effects.embers) {
      try { G.effects.embers(new THREE.Vector3(k.x, k.y + 1.45, k.z), 22, k.color, 0.85); } catch (e) {}
    }
  }

  S.tryCollect = (id, silent) => {
    const k = keys.find(x => x.id === id); if (!k || k.taken) return false;
    k.taken = true; S.stats.collected++;
    k.grp.visible = false;
    if (k.box) { const i = cols.indexOf(k.box); if (i >= 0) cols.splice(i, 1); if (k.box._rcol && G && G.physics && G.physics.removeStaticCollider) G.physics.removeStaticCollider(k.box._rcol); k.box._rcol = null; map._colDirty = true; }
    syncSockets();
    refreshSlotFx(k);
    if (!silent) {
      play('pickup', { vol: 0.8 });
      const n = count();
      notify(`🗝 拾取「${k.name}」(${k.place}) —— 远古古钥 ${n}/${KN}${n === KN ? ' · 三钥已齐，去泵房东侧的封印石门！' : ''}`, 'kill');
    }
    return true;
  };

  // 解除封印（门下沉 + 移走碰撞）
  S.open = (silent, by) => {
    if (S.unlocked) return false;
    S.unlocked = true; door.open = true; door.openT = 0; S.stats.doors++;
    const box = door.box, m = map, ph = G && G.physics;
    if (box) {
      const i = cols.indexOf(box); if (i >= 0) cols.splice(i, 1);
      if (box._rcol && ph && ph.removeStaticCollider) ph.removeStaticCollider(box._rcol);
      box._rcol = null; map._colDirty = true;
    }
    keys.forEach((k, i) => { const mm = door.socketMats[i]; if (mm) mm.color.setHex(k.color); });
    if (door.strip) door.strip.material.color.setHex(0x5dff8a);
    if (G && G.effects && G.effects.embers) { try { G.effects.embers(new THREE.Vector3(GATE.x - 0.4, GATE.y + 1.4, GATE.z), 40, 0xffc23d, 0.9); } catch (e) {} }
    if (!silent) {
      play('unlock', { vol: 0.9 }); play('door', { vol: 0.6 });
      notify(`🔓 三把古钥嵌入钥槽——「远古遗迹 · 封印石门」缓缓下沉，通往 B4 的楼梯打开了！${by ? '（by ' + by + '）' : ''}`, 'kill');
      if (hud && hud.setHint) hud.setHint('🔓 封印已解除：沿泵房东侧楼梯下到 B4 远古遗迹', 3.0);
    }
    return true;
  };

  // 故事 / 寻墓等兼容：上层已进入 B4 或模式要求时自动解除
  S.ensureOpen = (reason) => {
    if (S.unlocked) return;
    S.tryCollect('k1', true); S.tryCollect('k2', true); S.tryCollect('k3', true);
    door.gems.forEach((g, i) => { const m = door.socketMats[i]; if (m) m.color.setHex(keys[i].color); });
    S.open(true);
    if (reason) notify(reason, 'info');
  };

  S.elevatorBlock = (e, li, dest) => {
    if (!e || e.id !== 'lift_b3b4') return null;
    if (S.unlocked) return null;
    if (li === 1) return null;            // 从 B4 上行永远放行（防困死）
    const n = count();
    return `🔒 「远古遗迹 · 升降机」被符文封印锁死 —— 需集齐 3 把远古古钥（当前 ${n}/${KN}${n < KN ? '：还缺 ' + remaining().join('、') : ''}）`;
  };

  /* ── 交互提示 / F 使用 ── */
  S.promptText = () => {
    const p = player; if (!p || !p.alive || p.sit || p.inVehicle || p.elevator || p.ride) return '';
    const px = p.pos.x, py = p.pos.y, pz = p.pos.z;
    // 1) 古钥拾取台
    let best = null, bd = 2.4 * 2.4;
    for (const k of keys) {
      if (k.taken || Math.abs(py - k.y) > 1.8) continue;
      const d2 = (px - k.x) ** 2 + (pz - k.z) ** 2;
      if (d2 < bd) { bd = d2; best = k; }
    }
    if (best) return `拾取「${best.name}」（${best.place} · 古钥 ${count()}/${KN}）`;
    // 2) 封印石门
    if (Math.abs(py - GATE.y) < 1.8) {
      const d2 = (px - GATE.ix) ** 2 + (pz - GATE.iz) ** 2;
      if (d2 < GATE.r * GATE.r && !S.unlocked) {
        const n = count();
        return n >= KN ? '将三把古钥嵌入钥槽 · 开启「远古遗迹 · 封印石门」' : `🔒 远古遗迹 · 封印石门（古钥 ${n}/${KN} · 还缺：${remaining().join('、')}）`;
      }
    }
    return '';
  };

  S.tryUse = () => {
    const p = player; if (!p || !p.alive || p.sit || p.inVehicle || p.elevator || p.ride) return false;
    const px = p.pos.x, py = p.pos.y, pz = p.pos.z;
    // 古钥
    let best = null, bd = 2.4 * 2.4;
    for (const k of keys) {
      if (k.taken || Math.abs(py - k.y) > 1.8) continue;
      const d2 = (px - k.x) ** 2 + (pz - k.z) ** 2;
      if (d2 < bd) { bd = d2; best = k; }
    }
    if (best) { S.tryCollect(best.id, false); return true; }
    // 封印石门
    if (!S.unlocked && Math.abs(py - GATE.y) < 1.8 && (px - GATE.ix) ** 2 + (pz - GATE.iz) ** 2 < GATE.r * GATE.r) {
      const n = count();
      if (n <= 0) {
        S.stats.denied++; play('deny', { vol: 0.7 });
        notify(`🔒 「远古遗迹 · 封印石门」纹丝不动——需要集齐 3 把远古古钥：${remaining().join('、')}（散落在 B1 东地下街 · B2 中央站厅 · B3 泵房）`, 'warn');
        return true;
      }
      if (n < KN) {
        S.stats.denied++; play('deny', { vol: 0.7 });
        notify(`🗝 已嵌入 ${n}/${KN} 把古钥——门上的钥槽还缺：${remaining().join('、')}`, 'warn');
        return true;
      }
      S.open(false);
      return true;
    }
    return false;
  };

  /* ── 每帧更新：钥匙浮动/旋转/光环脉动 · 门体动画 ── */
  S.update = (dt, t) => {
    const p = player;
    // 模式兼容：寻墓模式 / 故事第五章起（位于 B4）→ 自动解除封印
    if (G) {
      if (G.tomb && G.tomb.active && !S.unlocked) S.ensureOpen('⚰ 寻墓模式：祭坛感应提前开启了 B4 遗迹封印');
      if (G.story && G.story.active && S.unlocked === false && (G.story.ch | 0) >= 4) S.ensureOpen('🔓 已身处遗迹之中——身后的封印随之闭合');
      if (p && p.pos && p.pos.y <= -20.4 && !S.unlocked) S.ensureOpen('🔓 你已进入 B4 远古遗迹');
    }
    const py = p && p.pos ? p.pos.y : 0;
    for (const k of keys) {
      if (k.taken) continue;
      if (Math.abs(py - k.y) > 26) continue;   // 远楼层不更新（省 CPU）
      if (k.kg) { k.kg.position.y = 1.42 + 0.07 * Math.sin(t * 2.2 + k.x); k.kg.rotation.y = t * 1.15 + k.z * 0.3; }
      if (k.ringMat) k.ringMat.color.setHex(k.color).multiplyScalar(0.72 + 0.28 * Math.sin(t * 3.1 + k.z));
    }
    // 门：徽记脉动 / 开启动画（下沉）
    if (door.grp && door.grp.visible) {
      if (Math.abs(py - GATE.y) < 30 || door.open) {
        if (door.emblem) door.emblem.rotation.z = t * 0.6;
        if (door.core) door.core.material.color.setHex(S.unlocked ? 0x5dff8a : 0x3ee6ff).multiplyScalar(0.7 + 0.3 * Math.sin(t * 3.4));
        if (door.open) {
          door.openT += dt;
          const k = ease(door.openT / 1.8);
          door.grp.position.y = GATE.y - k * (GATE.h + 0.25);
          if (k >= 1) { door.grp.visible = false; door.open = false; }
        }
      }
    }
  };

  /* ── 存档 ── */
  S.saveState = () => ({ taken: keys.filter(k => k.taken).map(k => k.id), unlocked: S.unlocked });
  S.restoreState = (st) => {
    if (!st) return;
    for (const id of (st.taken || [])) {
      const k = keys.find(x => x.id === id);
      if (k && !k.taken) { k.taken = true; if (k.grp) k.grp.visible = false; if (k.box) { const i = cols.indexOf(k.box); if (i >= 0) cols.splice(i, 1); if (k.box._rcol && G && G.physics && G.physics.removeStaticCollider) G.physics.removeStaticCollider(k.box._rcol); k.box._rcol = null; map._colDirty = true; } }
    }
    syncSockets();
    if (st.unlocked && !S.unlocked) {
      S.unlocked = true; door.open = false; door.openT = 1;
      const box = door.box, m = map, ph = G && G.physics;
      if (box) { const i = cols.indexOf(box); if (i >= 0) cols.splice(i, 1); if (box._rcol && ph && ph.removeStaticCollider) ph.removeStaticCollider(box._rcol); box._rcol = null; map._colDirty = true; }
      if (door.grp) door.grp.visible = false;
      if (door.strip) door.strip.material.color.setHex(0x5dff8a);
      keys.forEach((k, i) => { const mm = door.socketMats[i]; if (mm) mm.color.setHex(k.color); });
    }
  };

  /* ── 雷达标记 ── */
  S.radarMarks = () => {
    const out = [];
    for (const k of keys) if (!k.taken) out.push({ kind: 'key', x: k.x, z: k.z, y: k.y, color: k.color, name: k.name });
    if (!S.unlocked) out.push({ kind: 'gate', x: GATE.x, z: GATE.z, y: GATE.y, name: GATE.name });
    return out;
  };

  S.info = () => ({
    unlocked: S.unlocked, count: count(), need: KN,
    keys: keys.map(k => ({ id: k.id, name: k.name, x: +k.x.toFixed(2), y: k.y, z: +k.z.toFixed(2), moved: +k.moved.toFixed(2), taken: k.taken })),
    door: { open: S.unlocked, box: !!door.box, boxInMap: cols.indexOf(door.box) >= 0 },
    stats: S.stats,
  });

  syncSockets();
  return S;
}
