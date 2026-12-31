// ═══════════════════════════════════════════════════════════
// v4.14：T 组织产业网络 + 支援系统（恐怖分子在城市里的「强烈产业」）
//   · 8 处产业据点分布全岛（兵工厂 / 制药实验室 / 走私码头 / 地下钱庄 / 暗网网吧 / 改装车行 / 私兵营 / 伪造工坊）
//     每处 = 霓虹招牌 + T 旗帜 + 货箱油桶 + 地面光环 + 光柱信标 + 核心终端 + 2 名武装守卫（T 阵营『铁血守卫』）
//   · 产业经济：每处持续产出「产业资金 $」与「支援点 ⚡」（支援点上限 200）；累计支援点升组织等级（街头帮派→地下辛迪加→武装集团→黑金帝国，产出 ×1.00/1.15/1.30/1.50）
//   · 玩家立功（击杀警察 / 市民 / 帮援军或炮火击毙警察）→ 支援点 + 产业资金；被通缉期间支援点产出 +25%
//   · K 键面板呼叫支援（消耗支援点 + 冷却）：
//       弹药补给 / 战地医疗 / 武装援军 ×3（跟随玩家·自动对警开火）/ 军火空投箱（F 拾取 AK-47 + 防弹板）/ 火力覆盖（迫击炮砸警）
//   · 据点守卫会保护己方：玩家是 T 且被通缉时，据点 60m 内的守卫自动向靠近的警察/警车开火（不涨通缉）
//   · 玩家选 CT 阵营时可突袭据点：守卫敌对射击玩家，走近核心按 F 破坏（产业瘫痪 → 停产停支援，15 秒后自修复）
// 接口：main.js → G.terror = new TerrorIndustry({...});  init() / stop() / update(dt,t) / tryUse() / promptText() / callSupport(id) / addRep(kind)
// ═══════════════════════════════════════════════════════════
import * as THREE from 'three';
import { WEAPONS, WEAPON_IDS } from './weapons.js';

const FONT = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",system-ui,sans-serif';
const TAU = Math.PI * 2;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* ───────────── 8 类产业模板：资金 $/分 · 支援点 ⚡/分 ───────────── */
export const IND_TEMPLATES = [
  { id: 'arms',    name: '黑火兵工厂',     en: 'BLACKFIRE ARMS WORKS',       icon: '🔫', color: '#ff7a2a', funds: 95,  sup: 4.0, desc: '地下步枪与弹药生产线 —— T 组织的火力根源' },
  { id: 'chem',    name: '灰烬制药实验室', en: 'ASHEN PHARMA LAB',           icon: '⚗',  color: '#7dffb0', funds: 70,  sup: 3.2, desc: '管制药品与兴奋剂的地下工坊' },
  { id: 'smuggle', name: '夜潮走私码头',   en: 'NIGHTTIDE SMUGGLING PIER',   icon: '🚢', color: '#3ee6ff', funds: 120, sup: 3.0, desc: '凌晨靠岸的走私船与免税货柜' },
  { id: 'bank',    name: '黑金地下钱庄',   en: 'BLACKGOLD VAULT',            icon: '💰', color: '#ffd166', funds: 160, sup: 2.6, desc: '洗钱与高利贷的地下金库' },
  { id: 'intel',   name: '暗网情报网吧',   en: 'DARKNET CYBER CAFE',         icon: '🛰',  color: '#b86bff', funds: 60,  sup: 5.0, desc: '24 小时暗网机房 —— 情报比子弹更值钱' },
  { id: 'garage',  name: '黑市改装车行',   en: 'UNDERGROUND TUNER SHOP',     icon: '🏍',  color: '#ff5ad8', funds: 80,  sup: 3.0, desc: '偷来的车在这里改色、改牌、改命' },
  { id: 'camp',    name: '铁血私兵营',     en: 'IRONBLOOD MERC CAMP',        icon: '🎖',  color: '#ff4d4d', funds: 55,  sup: 6.0, desc: '雇佣兵训练营 —— 支援呼叫的兵源' },
  { id: 'forge',   name: '幽灵伪造工坊',   en: 'GHOST FORGERY WORKS',        icon: '🪪',  color: '#9dd0ff', funds: 100, sup: 2.4, desc: '假证件、伪钞与门禁卡的源头' },
];

/* 组织等级：累计支援点 → 产出倍率 */
export const TIER_INFO = [
  { name: '街头帮派',  need: 0,   mul: 1.00, color: '#9aa7b4' },
  { name: '地下辛迪加', need: 90,  mul: 1.15, color: '#7dffb0' },
  { name: '武装集团',  need: 260, mul: 1.30, color: '#ffb347' },
  { name: '黑金帝国',  need: 600, mul: 1.50, color: '#ff5ad8' },
];

/* 可呼叫的支援 */
export const SUPPORT_LIST = [
  { id: 'ammo',   name: '弹药补给', icon: '📦', pt: 20, cd: 18, desc: '补满主副武器备弹与弹匣，+ 绷带 ×2' },
  { id: 'medic',  name: '战地医疗', icon: '✚',  pt: 25, cd: 25, desc: '回满生命、护甲 +25、止血解毒，+ 急救包 ×1' },
  { id: 'squad',  name: '武装援军', icon: '🎖',  pt: 40, cd: 40, desc: '呼叫 3 名铁血雇佣兵到场：跟随你，自动向警察开火' },
  { id: 'arms',   name: '军火空投', icon: '🧨', pt: 55, cd: 55, desc: '在你面前空投补给箱：AK-47 · 防弹插板 · 弹药（走近按 F 拾取）' },
  { id: 'strike', name: '火力覆盖', icon: '💥', pt: 75, cd: 70, desc: '对 65m 内最近的警察 / 警车呼叫 6 发迫击炮弹（别站太近）' },
];

const SUPPORT_MAX = 200;
const HP_MAX = 500;
const GUARDS_PER = 2;
const MAX_SQUADS = 6;
const GUARD_DMG = [4, 8];        // 守卫打 CT 玩家
const GUARD_COP_DMG = [8, 16];   // 守卫打警察
const MILITIA_DMG = [12, 24];    // 援军打警察
const SHELL_DMG = 75;

function segDist2(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az; const l2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / l2; t = clamp(t, 0, 1);
  const qx = ax + dx * t, qz = az + dz * t; return (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
}

export class TerrorIndustry {
  constructor(opts) {
    this.scene = opts.scene; this.map = opts.map; this.physics = opts.physics || null;
    this.player = opts.player; this.remote = opts.remote; this.police = opts.police || null;
    this.hud = opts.hud; this.sfx = opts.sfx; this.effects = opts.effects || null;
    this.items = opts.items || null; this.vehicles = opts.vehicles || null;
    this.isBusy = opts.isBusy || (() => false);   // 其他面板（商店 / 背包 / 交易）打开时不让 K 开面板
    this.extraHostiles = null;   // v4.15：外部登记的敌对目标（如警察局派出的警员跟班）—— CT 阵营时守卫会攻击他们
    this.onClose = null;
    this.enabled = false; this.isOpen = false; this.t = 0;
    this.group = new THREE.Group(); this.group.name = 'terrorIndustry'; this.scene.add(this.group);
    this.industries = []; this.guards = []; this.squads = []; this.drops = []; this.strikes = [];
    this.funds = 0; this.support = 0; this.lifetime = 0; this.supportMax = SUPPORT_MAX; this.tier = -1;
    this.cd = {}; for (const s of SUPPORT_LIST) this.cd[s.id] = 0;
    this.stats = { copKills: 0, npcKills: 0, allyKills: 0, raids: 0, calls: 0, stops: 0 };
    this._seq = 0; this._ecoAcc = 0; this._hudAcc = 0; this._panelAcc = 0; this._dropAcc = 0;
    this._segs = null; this._matCache = new Map();
    this._buildDom();
    // 捕获阶段：K 开关面板；面板打开时 ESC / K / F 关闭并屏蔽其他游戏按键
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (this.isOpen) {
        if (e.code === 'Escape' || e.code === 'KeyK' || e.code === 'KeyF') { e.preventDefault(); e.stopPropagation(); this.close(); return; }
        if (['KeyB', 'KeyI', 'KeyH', 'KeyZ', 'KeyX', 'KeyG', 'KeyT', 'KeyC', 'KeyR', 'KeyE'].includes(e.code)) e.stopPropagation();
        return;
      }
      if (e.code === 'KeyK' && !e.repeat) {
        if (this.isBusy() || !this.player || !this.player.alive) return;
        e.preventDefault(); e.stopPropagation();
        this.open();
      }
    }, true);
  }

  /* ═══════════════════════ 生命周期 ═══════════════════════ */
  init() {
    this._clearEntities();
    this.enabled = true;
    this.funds = 0; this.support = 12; this.lifetime = 0; this.tier = -1; this.supportMax = SUPPORT_MAX;
    for (const s of SUPPORT_LIST) this.cd[s.id] = 0;
    this.stats = { copKills: 0, npcKills: 0, allyKills: 0, raids: 0, calls: 0, stops: 0 };
    this._seq = 0; this._ecoAcc = 0; this._hudAcc = 0; this._dropAcc = 0;
    if (!this._segs) this._segs = this._roadSegs();
    this.industries = []; this.guards = []; this.squads = []; this.drops = []; this.strikes = [];
    const N = IND_TEMPLATES.length; const taken = [];
    IND_TEMPLATES.forEach((tpl, i) => {
      const ang = (i / N) * TAU + Math.PI / 8;
      let sp = this._pickSpot(ang, taken);
      if (!sp) sp = { x: Math.cos(ang) * 110, z: Math.sin(ang) * 110 };
      taken.push(sp);
      let y = 0; if (this.map.floorHeight) { const fy = this.map.floorHeight(sp.x, sp.z, 0.4, 0.6); if (fy > -1000 && fy < 3) y = fy; }
      const yaw = Math.atan2(-sp.x, -sp.z);          // 招牌正对岛中心
      const ind = {
        id: 'ti_' + tpl.id, idx: i, tpl, kind: tpl.id, name: tpl.name, en: tpl.en, icon: tpl.icon, color: tpl.color,
        x: sp.x, y, z: sp.z, yaw, hp: HP_MAX, hpMax: HP_MAX, down: false, downT: 0, lastHit: -99,
        guards: [], guardAlive: GUARDS_PER, group: null, refs: null, raids: 0,
      };
      this._buildIndustryGroup(ind);
      // 2 名武装守卫（分站招牌两侧前方）
      const postL = [[-3.6, 3.4], [-1.2, 4.6]]; const postR = [[3.7, 3.2], [1.3, 4.7]];
      ind.guards.push(this._spawnGuard(ind, 0, postL[0][0], postL[0][1], postL[1][0], postL[1][1]));
      ind.guards.push(this._spawnGuard(ind, 1, postR[0][0], postR[0][1], postR[1][0], postR[1][1]));
      ind.guardAlive = GUARDS_PER;
      this.industries.push(ind);
    });
    this._updateTier(true);
    this._renderHud();
    if (this.hud && this.hud.notify) this.hud.notify('☠ T 组织产业网络已上线：8 处产业据点在全岛运转 · 按 K 查看产业 / 呼叫支援', 'info');
  }

  stop() {
    this.enabled = false; this.close();
    this._clearEntities();
    if (this.elHud) this.elHud.classList.add('hidden');
    if (this.el.root) this.el.root.classList.add('hidden');
  }

  _clearEntities() {
    for (const g of this.guards) { try { this.remote.remove(g.id); } catch (e) {} }
    for (const s of this.squads) { try { this.remote.remove(s.id); } catch (e) {} }
    for (const d of this.drops) { try { this.group.remove(d.group); } catch (e) {} }
    this.guards = []; this.squads = []; this.drops = []; this.strikes = [];
    for (const ind of this.industries) { if (ind.group) { try { this.group.remove(ind.group); } catch (e) {} } }
    this.industries = [];
  }

  /* ═══════════════════════ 选址（全岛 8 方位 · 空地 · 避让建筑 / 道路 / 既有据点） ═══════════════════════ */
  _roadSegs() {
    const net = this.map.roadNet; const segs = [];
    if (net && net.nodes && net.adj) {
      for (let i = 0; i < net.nodes.length; i++) for (const j of net.adj[i]) if (j > i) { const a = net.nodes[i], b = net.nodes[j]; segs.push([a.x, a.z, b.x, b.z]); }
    }
    return segs;
  }
  _spotFree(x, z, taken) {
    const map = this.map;
    if (map.inIsland && !map.inIsland(x, z, 24)) return false;
    if (map._indoorAt && map._indoorAt(x, z)) return false;
    for (const b of (map._blds || [])) { if (x > b[0] - 4 && x < b[2] + 4 && z > b[1] - 4 && z < b[3] + 4) return false; }
    for (const r of (map.radarRects || [])) { if (typeof r.x0 === 'number' && x > r.x0 - 4 && x < r.x1 + 4 && z > r.z0 - 4 && z < r.z1 + 4) return false; }
    if (this._segs) for (const s of this._segs) { if (segDist2(x, z, s[0], s[1], s[2], s[3]) < 9 * 9) return false; }
    for (const s of taken) if ((s.x - x) ** 2 + (s.z - z) ** 2 < 48 * 48) return false;
    const fy = this.map.floorHeight ? this.map.floorHeight(x, z, 0.4, 0.6) : 0;
    if (!(fy > -0.5 && fy < 0.7)) return false;
    if (this.map.collideXZ) { const pos = { x, y: fy, z }; this.map.collideXZ(pos, 1.5, 1.8, 0.35); if (Math.hypot(pos.x - x, pos.z - z) > 0.06) return false; }
    return true;
  }
  _pickSpot(ang, taken) {
    const map = this.map;
    const R = map.islandRadius ? map.islandRadius(ang) : 280;
    for (const f of [0.55, 0.5, 0.6, 0.45, 0.65, 0.4, 0.7, 0.35, 0.3, 0.76]) {
      const bx = Math.cos(ang) * R * f, bz = Math.sin(ang) * R * f;
      for (const rad of [0, 7, 14, 22, 32, 44, 58, 74]) {
        const n = rad === 0 ? 1 : 8;
        for (let k = 0; k < n; k++) {
          const a = k / n * TAU + ang;
          const x = bx + Math.cos(a) * rad, z = bz + Math.sin(a) * rad;
          if (this._spotFree(x, z, taken)) return { x, z };
        }
      }
    }
    return null;
  }

  /* ═══════════════════════ 据点建模（招牌 / 旗帜 / 货箱 / 光柱 / 终端） ═══════════════════════ */
  _mat(color, emissive = 0x000000, extra = {}) { return new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 1, roughness: 0.72, metalness: 0.25, ...extra }); }

  _signTex(ind) {
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 160; const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 640, 160); gr.addColorStop(0, '#0a0705'); gr.addColorStop(0.55, '#1b1008'); gr.addColorStop(1, '#0a0705');
    g.fillStyle = gr; g.fillRect(0, 0, 640, 160);
    // 边框 + 警示斜纹
    g.strokeStyle = ind.color; g.lineWidth = 6; g.strokeRect(5, 5, 630, 150);
    g.fillStyle = ind.color; g.globalAlpha = 0.9;
    for (let i = 0; i < 9; i++) { g.save(); g.translate(20 + i * 14, 152); g.rotate(-0.6); g.fillRect(0, -8, 6, 22); g.restore(); }
    g.globalAlpha = 1;
    // 左侧 T 徽标
    g.fillStyle = ind.color; g.beginPath(); g.moveTo(24, 24); g.lineTo(132, 24); g.lineTo(132, 136); g.lineTo(24, 136); g.closePath(); g.fill();
    g.fillStyle = '#0a0705'; g.font = `900 96px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('T', 78, 84);
    // 名称 + 英文
    g.textAlign = 'left'; g.fillStyle = '#fff3df'; g.font = `900 50px ${FONT}`; g.fillText(ind.name, 152, 62);
    g.fillStyle = ind.color; g.font = `700 20px ${FONT}`; g.fillText('T 组织产业 · ' + ind.en, 154, 112);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return tex;
  }
  _bannerTex(ind) {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 384; const g = cv.getContext('2d');
    g.fillStyle = '#0c0907'; g.fillRect(0, 0, 128, 384);
    g.fillStyle = ind.color; g.fillRect(0, 0, 128, 26); g.fillRect(0, 358, 128, 26);
    g.strokeStyle = ind.color; g.lineWidth = 6; g.beginPath(); g.arc(64, 172, 46, 0, TAU); g.stroke();
    g.fillStyle = ind.color; g.font = `900 78px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('T', 64, 174);
    g.fillStyle = '#ffd9b0'; g.font = `700 22px ${FONT}`; g.fillText('不 留 活 口', 64, 282);
    g.font = `700 13px ${FONT}`; g.fillStyle = ind.color; g.fillText('T-SYNDICATE', 64, 316);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return tex;
  }

  _buildIndustryGroup(ind) {
    const g = new THREE.Group(); g.position.set(ind.x, ind.y, ind.z); g.rotation.y = ind.yaw;
    const col = new THREE.Color(ind.color);
    const refs = { signMats: [], beacons: [], rings: [], coreMats: [], darkMats: [] };
    const add = (mesh, x, y, z, rx = 0, ry = 0, rz = 0) => { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = false; g.add(mesh); return mesh; };

    // 地基圆台 + 发光地环
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 0.14, 36), this._mat(0x1a1c22, 0x000000, { roughness: 0.9, metalness: 0.1 }));
    add(pad, 0, 0.07, 0);
    const ringMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, side: THREE.DoubleSide, toneMapped: false, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.4, 5.1, 48), ringMat); add(ring, 0, 0.16, 0, -Math.PI / 2, 0, 0);
    refs.rings.push(ringMat);
    const ring2Mat = new THREE.MeshBasicMaterial({ color: 0xffe0c0, transparent: true, opacity: 0.28, side: THREE.DoubleSide, toneMapped: false, depthWrite: false });
    add(new THREE.Mesh(new THREE.RingGeometry(2.5, 2.62, 40), ring2Mat), 0, 0.17, 0, -Math.PI / 2, 0, 0);
    refs.rings.push(ring2Mat);

    // 招牌：双立柱 + 框体 + 正反面发光字
    const poleM = this._mat(0x2a2e36, 0x000000, { metalness: 0.6, roughness: 0.45 });
    for (const px of [-2.95, 2.95]) add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.3, 0.18), poleM), px, 1.65, 0.0);
    add(new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.78, 0.2), this._mat(0x14110e, col, { emissiveIntensity: 0.25, metalness: 0.5 })), 0, 3.85, 0);
    const st = this._signTex(ind);
    const signMatF = new THREE.MeshBasicMaterial({ map: st, toneMapped: false });
    const signMatB = new THREE.MeshBasicMaterial({ map: st, toneMapped: false });
    const sw = 6.3, sh = 1.56;
    add(new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), signMatF), 0, 3.85, 0.105);
    add(new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), signMatB), 0, 3.85, -0.105, 0, Math.PI, 0);
    refs.signMats.push(signMatF, signMatB);
    // 招牌顶灯条
    const stripMat = new THREE.MeshBasicMaterial({ color: col, toneMapped: false });
    add(new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.07, 0.26), stripMat), 0, 4.78, 0);
    refs.signMats.push(stripMat);

    // T 旗帜（招牌两侧，朝向正前）
    const bt = this._bannerTex(ind);
    const bMat = new THREE.MeshBasicMaterial({ map: bt, side: THREE.DoubleSide, toneMapped: false });
    for (const bx of [-4.4, 4.4]) {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.2, 8), poleM), bx, 2.1, 1.3);
      add(new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.55), bMat), bx + (bx < 0 ? 0.5 : -0.5), 2.85, 1.34, 0, bx < 0 ? 0.25 : -0.25, 0);
      refs.signMats.push(bMat);
    }

    // 货箱 / 油桶（两侧与后方）
    const crateM1 = this._mat(0x6f5a3a, 0x000000, { roughness: 0.85 }), crateM2 = this._mat(0x4a4f55, 0x000000, { metalness: 0.5 });
    const barrelM1 = this._mat(0x5a2a1e, 0x000000, { metalness: 0.45 }), barrelM2 = this._mat(0x2f4a3a, 0x000000, { metalness: 0.45 });
    const crates = [[-4.6, 2.2, 0.9, 0.8, 0.9, crateM1], [-4.4, 3.1, 0.7, 0.6, 0.7, crateM2], [4.9, 2.0, 1.0, 0.85, 0.8, crateM2], [4.7, 2.9, 0.8, 0.65, 0.8, crateM1], [-2.2, -2.6, 1.1, 0.9, 1.0, crateM2], [2.3, -2.7, 0.9, 0.75, 0.9, crateM1]];
    for (const [x, z, w, h, d, m] of crates) { const c = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, h / 2 + 0.1, z); c.rotation.y = (x * 0.37) % 1.2; }
    for (const [x, z, m] of [[-3.2, -3.0, barrelM1], [-2.5, -3.2, barrelM2], [5.6, 0.6, barrelM1], [-5.8, 0.8, barrelM2]]) {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 14), m), x, 0.56, z);
      add(new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.025, 6, 16), this._mat(0x202429)), x, 0.74, z, Math.PI / 2, 0, 0);
    }

    // 核心终端（CT 突袭目标）：黑色机柜 + 橙色灯条
    const coreMats = [];
    const coreM = this._mat(0x14161b, 0x000000, { metalness: 0.6, roughness: 0.4 });
    const coreLed = new THREE.MeshBasicMaterial({ color: col, toneMapped: false });
    coreMats.push(coreM, coreLed);
    const core = new THREE.Group(); core.position.set(0, 0.1, 2.4);
    const cb = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.15, 0.72), coreM); cb.position.y = 0.58; core.add(cb);
    const cl = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.09, 0.04), coreLed); cl.position.set(0, 0.9, 0.37); core.add(cl);
    const cl2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.04), coreLed); cl2.position.set(-0.42, 0.52, 0.37); core.add(cl2);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), new THREE.MeshBasicMaterial({ color: 0x1c0d04, toneMapped: false })); scr.position.set(0.2, 0.62, 0.365); core.add(scr);
    g.add(core);
    refs.core = core; refs.coreMats = coreMats;

    // 光柱信标（远处可见）
    for (const [lx, lz] of [[-5.4, -4.6], [5.4, -4.6]]) {
      const bMat2 = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 52, 10, 1, true), bMat2); beam.position.set(lx, 26, lz); g.add(beam);
      refs.beacons.push(beam, bMat2);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.5, 10), this._mat(0x2a2e36)), lx, 0.35, lz);
    }

    this.group.add(g);
    ind.group = g; ind.refs = refs;
  }

  // 据点局部位移 → 世界坐标（three 绕 Y 旋转：x' = x cos + z sin，z' = -x sin + z cos）
  _loc(cx, cz, yaw, lx, lz) { const c = Math.cos(yaw), s = Math.sin(yaw); return [cx + lx * c + lz * s, cz - lx * s + lz * c]; }

  /* ═══════════════════════ 守卫实体（T 阵营 · 铁血守卫） ═══════════════════════ */
  _spawnGuard(ind, i, lx, lz, lx2, lz2) {
    const [gx, gz] = this._loc(ind.x, ind.z, ind.yaw, lx, lz);
    const [gx2, gz2] = this._loc(ind.x, ind.z, ind.yaw, lx2, lz2);
    const id = 'tguard_' + ind.kind + '_' + i;
    const r = this.remote.upsert(id, { name: ind.name + ' · 守卫' + (i + 1), team: 'T', npc: false });
    r.fixed = true; r.cop = false; r.npc = false; r.dummyHome = null;
    r.x = gx; r.z = gz; r.y = ind.y; r.yaw = ind.yaw; r.alive = true; r.hp = 100; r.armor = 0; r.helmet = 0; r.flags = 0;
    r.weapon = Math.max(0, WEAPON_IDS.indexOf('ak47'));
    if (r.gun) r.gun.visible = true;
    r.group.position.set(gx, ind.y, gz); r.group.rotation.y = r.yaw; r.group.visible = true;
    if (r.tag) r.tag.visible = true;
    const g = {
      id, r, ind, home: [gx, gz], post: [gx, gz], alt: [gx2, gz2], toAlt: false, pause: 1 + Math.random() * 3, dir: i ? 1 : -1,
      state: 'idle', fireT: 0.6 + Math.random() * 0.6, deadT: 0, hpSeen: 100, stuck: 0, avoid: 0, avoidT: 0, strafe: 1, strafeT: 0,
      phase: Math.random() * TAU, yaw0: ind.yaw, walkP: 0, target: null,
    };
    // 让 remote 里知道 npcData 为 null（不是 NpcSystem 的 NPC）
    r.npcData = null;
    this.guards.push(g);
    return g;
  }

  _respawnGuard(g) {
    const r = g.r;
    r.x = g.home[0]; r.z = g.home[1]; r.y = g.ind.y; r.yaw = g.ind.yaw; r.hp = 100; r.alive = true; r.flags = 0;
    if (this.remote.resetBody) this.remote.resetBody(r);
    r.group.visible = true; r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
    g.deadT = 0; g.state = 'idle'; g.hpSeen = 100; g.path = null; g.stuck = 0;
  }

  /* ═══════════════════════ 战斗辅助 ═══════════════════════ */
  _hurtPlayer(dmg, fromName, fx, fz) {
    const p = this.player; if (!p || !p.alive) return;
    if (!p.solo && p.netSend) return;                // 联机：本地不做未同步伤害（避免和服务器权威打架）
    let d = dmg, armor = p.armor || 0;
    if (armor > 0) { const ab = Math.min(armor, Math.ceil(d * 0.5)); armor -= ab; d -= ab; }
    const hp = Math.max(0, p.hp - d);
    p.onHurt({ hp, armor, helmet: p.helmet, dmg: d, x: fx, z: fz, part: 'body', fromName, weapon: 'ak47', hs: false });
  }

  // 从 from 枪口射向 (tx,ty,tz)：枪口焰 + 枪声 + 曳光弹 + 命中判定回调
  _fireShot(fromX, fromY, fromZ, tx, ty, tz, opts) {
    const dx = tx - fromX, dz = tz - fromZ, d = Math.hypot(dx, dz, (ty - fromY)) || 1;
    const fx = dx / d, fy = (ty - fromY) / d, fz = dz / d;
    const mx = fromX + fx * 0.55, my = fromY + fy * 0.55, mz = fromZ + fz * 0.55;
    if (this.effects && this.effects.muzzleFlash) this.effects.muzzleFlash([mx, my, mz], { x: fx, y: fy, z: fz }, { size: 0.28, light: 9 });
    if (this.sfx && this.sfx.spatial) this.sfx.spatial(opts.sound || 'rifle', mx, my, mz, { vol: opts.vol || 0.85, maxDist: 95 });
    const hit = Math.random() < opts.chance;
    let hx, hy, hz;
    if (hit) { hx = tx; hy = ty; hz = tz; }
    else { const a = Math.random() * TAU, rr = 0.7 + Math.random() * 1.4; hx = tx + Math.cos(a) * rr; hy = ty + (Math.random() - 0.5) * 0.9; hz = tz + Math.sin(a) * rr; }
    if (this.effects && this.effects.tracer) this.effects.tracer([mx, my, mz], [hx, hy, hz], 0xffd27a);
    return hit;
  }

  _allyKillCheck(res, src, r) {
    if (res && res.killed) {
      this.stats.allyKills++;
      this.support = Math.min(this.supportMax, this.support + 3); this.lifetime += 3; this.funds += 90;
      this._updateTier();
      if (this.hud && this.hud.notify) this.hud.notify(`🎖 ${src} 击毙 ${r && r.info ? r.info.name : '警察'} · 支援 +3 · 产业资金 +$90`, 'kill');
      this._renderHud();
    }
  }

  /* ═══════════════════════ 每帧更新 ═══════════════════════ */
  update(dt, t) {
    if (!this.enabled) return;
    this.t = t;
    // 冷却
    for (const k in this.cd) if (this.cd[k] > 0) this.cd[k] = Math.max(0, this.cd[k] - dt);
    // 经济（4Hz 累加）
    this._ecoAcc += dt;
    if (this._ecoAcc >= 0.25) { this._eco(dt, this._ecoAcc); this._ecoAcc = 0; }
    // 守卫
    for (const g of this.guards) this._updateGuard(g, dt, t);
    // 援军
    for (let i = this.squads.length - 1; i >= 0; i--) this._updateSquad(this.squads[i], i, dt, t);
    // 空投箱
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const dd = this.drops[i]; dd.t += dt;
      if (dd.ring) dd.ring.rotation.z += dt * 1.2;
      if (dd.beam) dd.beam.material.opacity = 0.12 + 0.05 * Math.sin(t * 2.4 + i);
      if (dd.t > 90) { this.group.remove(dd.group); this.drops.splice(i, 1); }
    }
    // 炮火覆盖
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i]; if (t < s.t) continue;
      this.strikes.splice(i, 1); this._explode(s.x, s.z);
    }
    // 据点动画（光环呼吸 / 信标闪烁）
    for (const ind of this.industries) {
      const rf = ind.refs; if (!rf) continue;
      const k = 0.5 + 0.5 * Math.sin(t * 2.2 + ind.idx);
      for (const m of rf.rings) m.opacity = ind.down ? 0.08 : (0.32 + 0.3 * k);
      for (let i = 0; i < rf.beacons.length; i += 2) rf.beacons[i + 1].opacity = ind.down ? 0.02 : (0.12 + 0.07 * k);
      if (rf.core) rf.core.rotation.y = Math.sin(t * 0.8 + ind.idx) * 0.12;
    }
    // HUD
    this._hudAcc += dt;
    if (this._hudAcc >= 0.25) { this._hudAcc = 0; this._renderHud(); if (this.isOpen) { this._panelAcc += 0.25; if (this._panelAcc >= 0.3500001 || true) { this._livePanel(); } } }
  }

  _eco(dt, span) {
    const mul = (TIER_INFO[Math.max(0, this.tier)] || TIER_INFO[0]).mul;
    const p = this.player;
    const wanted = !!(p && this.police && this.police.enabled && this.police.wanted > 0);
    const heatMul = wanted ? 1.25 : 1.0;           // 被通缉期间全城混乱：支援点 +25%
    let inc = 0, sup = 0;
    for (const ind of this.industries) {
      if (ind.down) { ind.downT += span; if (ind.downT >= 15) { ind.down = false; ind.downT = 0; ind.hp = ind.hpMax; this._setIndustryLook(ind, true); if (this.hud && this.hud.notify) this.hud.notify(`🏭 「${ind.name}」已抢修恢复运转`, 'info'); } continue; }
      ind.downT = 0;
      if (ind.hp < ind.hpMax && this.t - ind.lastHit > 8) ind.hp = Math.min(ind.hpMax, ind.hp + 7 * span);
      inc += ind.tpl.funds / 60 * mul * span;
      sup += ind.tpl.sup / 60 * mul * heatMul * span;
    }
    this.funds += inc;
    if (sup > 0) { this.support = Math.min(this.supportMax, this.support + sup); this.lifetime += sup; this._updateTier(); }
  }

  _updateTier(silent = false) {
    let ti = 0; for (let i = 0; i < TIER_INFO.length; i++) if (this.lifetime >= TIER_INFO[i].need) ti = i;
    if (ti > this.tier) {
      const prev = this.tier; this.tier = ti;
      if (!silent && prev >= 0) {
        const T = TIER_INFO[ti];
        if (this.hud && this.hud.notify) this.hud.notify(`🦅 T 组织升级 → 「${T.name}」：产业产出 ×${T.mul.toFixed(2)}`, 'kill');
        if (this.sfx) this.sfx.play('win', { vol: 0.45 });
      }
      if (this.enabled) this._renderHud();
    }
  }

  _setIndustryLook(ind, on) {
    const rf = ind.refs; if (!rf) return;
    for (const m of rf.signMats) m.opacity = on ? 1 : 0.28;
    for (const m of rf.signMats) m.transparent = !on;
    for (const m of rf.coreMats) { if (m.emissive) m.emissiveIntensity = on ? 1 : 0.05; }
    if (rf.core) rf.core.rotation.z = on ? 0 : 0.16;
  }

  /* ─────────────── 守卫 AI ─────────────── */
  _nearestCop(x, z, maxD) {
    if (!this.police || !this.police.enabled) return null;
    let best = null, bd = maxD * maxD;
    for (const c of this.police.cops) {
      const r = c.r; if (!r.alive) continue;
      const d2 = (r.x - x) ** 2 + (r.z - z) ** 2;
      if (d2 < bd && Math.abs((r.y || 0) - 0) < 4) { bd = d2; best = r; }
    }
    return best;
  }

  _updateGuard(g, dt, t) {
    const r = g.r, p = this.player, ind = g.ind;
    const aliveGuards = ind.guards.filter((x) => x.r.alive).length; ind.guardAlive = aliveGuards;
    if (!r.alive) {
      if (!g.deadT) g.deadT = t;
      if (t - g.deadT > 26) this._respawnGuard(g);
      else if (r.tag) r.tag.visible = false;
      return;
    }
    g.deadT = 0;
    const px = p.pos.x, py = p.pos.y, pz = p.pos.z;
    const dP = Math.hypot(px - r.x, pz - r.z);
    const far = dP > 95;
    const allied = this._isAlly();
    const hostile = !allied && p.alive && !(p.inVehicle && false);
    let target = null, tgtKind = '';
    const eyeY = r.y + 1.45;
    if (hostile && dP < 26 && Math.abs(py - r.y) < 5) {
      if (p.solo || !p.netSend) {
        if (this.map.hasLOS(r.x, eyeY, r.z, px, py + 1.15, pz)) { target = { x: px, y: py + 1.15, z: pz }; tgtKind = 'player'; }
      }
    }
    // v4.15：玩家 CT 阵营时，守卫也会把玩家身边的警员跟班当作目标（最近且有视线者优先）
    if (hostile && typeof this.extraHostiles === 'function' && dP < 62) {
      const list = this.extraHostiles();
      if (list && list.length) {
        let best = null, bd = 26;
        for (const e of list) {
          if (!e || !e.alive) continue;
          const de = Math.hypot(e.x - r.x, e.z - r.z);
          if (de >= bd || Math.abs((e.y || 0) - r.y) > 5) continue;
          if (!this.map.hasLOS(r.x, eyeY, r.z, e.x, (e.y || 0) + 1.15, e.z)) continue;
          bd = de; best = e;
        }
        if (best && (!target || bd < dP)) { target = { x: best.x, y: (best.y || 0) + 1.15, z: best.z }; tgtKind = 'ally'; g.allyR = best; }
      }
    }
    if (!target && allied && p.alive && this.police && this.police.enabled && this.police.wanted > 0 && dP < 62) {
      const cop = this._nearestCop(r.x, r.z, 30);
      if (cop && this.map.hasLOS(r.x, eyeY, r.z, cop.x, cop.y + 1.15, cop.z)) { target = { x: cop.x, y: cop.y + 1.15, z: cop.z }; tgtKind = 'cop'; g.copR = cop; }
    }
    g.target = tgtKind || null;
    if (target) {   // 战斗：面向目标 + 小步横移 + 点射
      g.state = 'fight';
      const dx = target.x - r.x, dz = target.z - r.z, d = Math.hypot(dx, dz) || 1;
      const fx = dx / d, fz = dz / d;
      r.yaw = Math.atan2(-fx, -fz);
      g.strafeT -= dt; if (g.strafeT <= 0) { g.strafeT = 1.1 + Math.random() * 1.4; g.strafe = Math.random() < 0.5 ? 1 : -1; }
      let moving = false;
      if (d > 15) moving = this._walkGuard(g, r.x - fz * g.strafe * 2.2 + fx * 2, r.z + fx * g.strafe * 2.2 + fz * 2, 1.6, dt);
      else if (d < 6) moving = this._walkGuard(g, r.x - fx * 2 + fz * g.strafe * 1.6, r.z - fz * 2 - fx * g.strafe * 1.6, 1.5, dt);
      else if (d > 12) moving = this._walkGuard(g, r.x - fz * g.strafe * 2.4, r.z + fx * g.strafe * 2.4, 1.3, dt);
      r.flags = moving ? 8 : 0;
      g.fireT -= dt;
      if (g.fireT <= 0) {
        g.fireT = 0.72 + Math.random() * 0.5;
        const hit = this._fireShot(r.x, r.y + 1.38, r.z, target.x, target.y, target.z, { chance: 0.38, sound: 'rifle', vol: 0.9 });
        if (hit) {
          if (tgtKind === 'player') { const dmg = GUARD_DMG[0] + Math.floor(Math.random() * (GUARD_DMG[1] - GUARD_DMG[0] + 1)); this._hurtPlayer(dmg, r.info.name, r.x, r.z); }
          else if (g.copR && g.copR.alive) { const dmg = GUARD_COP_DMG[0] + Math.floor(Math.random() * (GUARD_COP_DMG[1] - GUARD_COP_DMG[0] + 1)); const res = this.remote.soloDamage(g.copR.id, dmg, { ally: true, part: 'body', dir: { x: fx, y: 0.05, z: fz } }); this._allyKillCheck(res, '据点守卫', g.copR); }
          else if (tgtKind === 'ally' && g.allyR && g.allyR.alive) {   // v4.15：打警员跟班（不涨玩家通缉，殉职由警员派遣系统结算）
            const dmg = GUARD_COP_DMG[0] + Math.floor(Math.random() * (GUARD_COP_DMG[1] - GUARD_COP_DMG[0] + 1));
            this.remote.soloDamage(g.allyR.id, dmg, { ally: true, part: 'body', dir: { x: fx, y: 0.05, z: fz } });
          }
        }
      }
    } else {        // 巡逻：在岗哨两点间踱步 + 停留张望
      g.state = 'idle';
      if (g.pause > 0) {
        g.pause -= dt; r.flags = 0;
        r.yaw = g.yaw0 + Math.sin(t * 0.55 + g.phase) * 0.55;
      } else {
        const wp = g.toAlt ? g.alt : g.post;
        const dd = Math.hypot(wp[0] - r.x, wp[1] - r.z);
        if (dd < 0.5) { g.toAlt = !g.toAlt; g.pause = 2.5 + Math.random() * 3.5; r.flags = 0; }
        else { const mv = this._walkGuard(g, wp[0], wp[1], 0.75, dt); r.flags = mv ? 8 : 0; if (!mv) { g.stuck += dt; if (g.stuck > 1.2) { g.toAlt = !g.toAlt; g.stuck = 0; g.pause = 1; } } else g.stuck = 0; }
      }
    }
    // 落脚高度 + 应用位置（remote.update 在本系统之前跑，故这里再写一次 group 位姿）
    if (!far) { const fy = this.map.floorHeight ? this.map.floorHeight(r.x, r.z, 0.3, r.y + 0.45) : r.y; if (fy > -1000 && Math.abs(fy - r.y) < 3) r.y = fy; }
    r.fixed = true;
    r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
    if (r.gun) r.gun.visible = true;
    if (r.tag) r.tag.visible = dP < 55;
  }

  _walkGuard(g, tx, tz, speed, dt) {
    const r = g.r;
    let dx = tx - r.x, dz = tz - r.z; const d = Math.hypot(dx, dz);
    if (d < 0.08) return 0;
    dx /= d; dz /= d;
    if (g.avoidT > 0) { g.avoidT -= dt; const a = (g.avoid || 1) * 1.0, ca = Math.cos(a), sa = Math.sin(a); const nx = dx * ca - dz * sa, nz = dx * sa + dz * ca; dx = nx; dz = nz; } else g.avoid = 0;
    if (g.state !== 'fight' || g.avoidT <= 0) r.yaw = Math.atan2(-dx, -dz);
    const step = Math.min(speed * dt, d);
    const pos = { x: r.x + dx * step, y: r.y, z: r.z + dz * step };
    if (this.map.collideXZ) this.map.collideXZ(pos, 0.36, 1.75, 0.42);
    const moved = Math.hypot(pos.x - r.x, pos.z - r.z);
    r.x = pos.x; r.z = pos.z;
    const frac = step > 1e-6 ? moved / step : 0;
    if (frac < 0.4) g.stuck += dt; else g.stuck = Math.max(0, g.stuck - dt * 2.5);
    if (g.stuck > 0.45 && !g.avoidT) { g.avoid = Math.random() < 0.5 ? 1 : -1; g.avoidT = 0.8; g.stuck = 0; }
    return frac > 0.3;
  }

  /* ─────────────── 武装援军 AI ─────────────── */
  _spawnSquad(n, t) {
    const p = this.player; let made = 0;
    for (let i = 0; i < n; i++) {
      if (this.squads.length >= MAX_SQUADS) break;
      const sp = this._freeNear(p.pos.x, p.pos.z, 4.5, 8);
      const id = 'tsquad_' + (++this._seq);
      const r = this.remote.upsert(id, { name: 'T 援军 · 铁血 ' + String(this._seq).padStart(2, '0'), team: 'T', npc: false });
      r.fixed = true; r.cop = false; r.npc = false; r.dummyHome = null;
      let y = 0; if (this.map.floorHeight) { const fy = this.map.floorHeight(sp.x, sp.z, 0.35, p.pos.y + 1.2); if (fy > -1000 && Math.abs(fy - p.pos.y) < 4) y = fy; }
      r.x = sp.x; r.z = sp.z; r.y = y; r.yaw = p.yaw; r.alive = true; r.hp = 100; r.armor = 0; r.helmet = 0; r.flags = 0;
      r.weapon = Math.max(0, WEAPON_IDS.indexOf('ak47'));
      if (r.gun) r.gun.visible = true;
      r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw; r.group.visible = true;
      if (r.tag) r.tag.visible = true;
      r.npcData = null;
      this.squads.push({ id, r, born: t, deadT: 0, fireT: 0.4 + Math.random() * 0.4, stuck: 0, avoid: 0, avoidT: 0, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 1 + Math.random() });
      made++;
    }
    return made;
  }

  _updateSquad(s, idx, dt, t) {
    const r = s.r, p = this.player;
    if (!r.alive) {
      if (!s.deadT) { s.deadT = t; if (this.hud && this.hud.notify) this.hud.notify(`💀 ${r.info.name} 阵亡`, 'warn'); }
      if (r.tag) r.tag.visible = false;
      if (t - s.deadT > 5) { try { this.remote.remove(s.id); } catch (e) {} this.squads.splice(idx, 1); }
      return;
    }
    if (t - s.born > 150 || !this._isAlly()) {   // 任务结束 / 玩家换边 → 撤回
      if (this.hud && this.hud.notify) this.hud.notify(`🎖 ${r.info.name} 任务结束，撤回据点`, '');
      try { this.remote.remove(s.id); } catch (e) {} this.squads.splice(idx, 1); return;
    }
    const eyeY = r.y + 1.45;
    // 目标：最近的、有视线的存活警察（优先玩家 45m 范围内的）
    let tgt = null, bd = 36 * 36;
    if (this.police && this.police.enabled) {
      for (const c of this.police.cops) {
        const cr = c.r; if (!cr.alive) continue;
        if (Math.hypot(cr.x - p.pos.x, cr.z - p.pos.z) > 48) continue;
        const d2 = (cr.x - r.x) ** 2 + (cr.z - r.z) ** 2; if (d2 >= bd) continue;
        if (!this.map.hasLOS(r.x, eyeY, r.z, cr.x, cr.y + 1.15, cr.z)) continue;
        bd = d2; tgt = cr;
      }
    }
    let moving = false;
    if (tgt) {   // 交火
      const dx = tgt.x - r.x, dz = tgt.z - r.z, d = Math.hypot(dx, dz) || 1;
      const fx = dx / d, fz = dz / d;
      r.yaw = Math.atan2(-fx, -fz);
      s.strafeT -= dt; if (s.strafeT <= 0) { s.strafeT = 0.9 + Math.random() * 1.2; s.strafe = Math.random() < 0.5 ? 1 : -1; }
      if (d > 16) moving = this._walkGuard(s, r.x + fx * 3, r.z + fz * 3, 4.0, dt);
      else if (d < 7) moving = this._walkGuard(s, r.x - fx * 3 + fz * s.strafe * 2, r.z - fz * 3 - fx * s.strafe * 2, 3.4, dt);
      else moving = this._walkGuard(s, r.x - fz * s.strafe * 2.5, r.z + fx * s.strafe * 2.5, 2.2, dt);
      s.fireT -= dt;
      if (s.fireT <= 0) {
        s.fireT = 0.55 + Math.random() * 0.4;
        const hit = this._fireShot(r.x, r.y + 1.38, r.z, tgt.x, tgt.y + 1.15, tgt.z, { chance: 0.42, sound: 'rifle', vol: 0.8 });
        if (hit && tgt.alive) {
          const dmg = MILITIA_DMG[0] + Math.floor(Math.random() * (MILITIA_DMG[1] - MILITIA_DMG[0] + 1));
          const res = this.remote.soloDamage(tgt.id, dmg, { ally: true, part: 'body', dir: { x: fx, y: 0.05, z: fz } });
          this._allyKillCheck(res, 'T 援军', tgt);
        }
      }
    } else {     // 跟随玩家
      const dx = p.pos.x - r.x, dz = p.pos.z - r.z; const d = Math.hypot(dx, dz);
      if (d > 42) {   // 掉队太远 → 直接追上（避免被地形卡死）
        const sp = this._freeNear(p.pos.x, p.pos.z, 4, 7); r.x = sp.x; r.z = sp.z; r.y = p.pos.y;
        r.group.position.set(r.x, r.y, r.z);
      } else if (d > 6.5) moving = this._walkGuard(s, p.pos.x, p.pos.z, 4.4, dt);
      else { // 停步警戒：面向玩家外围
        let want = Math.atan2(-(p.pos.x - r.x), -(p.pos.z - r.z));
        let dy = want - r.yaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU; r.yaw += dy * Math.min(1, dt * 4);
      }
    }
    r.flags = moving ? 8 : 0;
    const fy = this.map.floorHeight ? this.map.floorHeight(r.x, r.z, 0.3, r.y + 0.45) : r.y;
    if (fy > -1000 && Math.abs(fy - r.y) < 3.5) r.y = fy;
    r.fixed = true;
    r.group.position.set(r.x, r.y, r.z); r.group.rotation.y = r.yaw;
    if (r.gun) r.gun.visible = true;
    if (r.tag) r.tag.visible = true;
  }

  _freeNear(cx, cz, r0, r1) {
    for (let k = 0; k < 28; k++) {
      const a = Math.random() * TAU, d = r0 + Math.random() * (r1 - r0);
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (this.map.inIsland && !this.map.inIsland(x, z, 3)) continue;
      const pos = { x, y: 0, z };
      if (this.map.collideXZ) this.map.collideXZ(pos, 0.36, 1.75, 0.35);
      if (Math.hypot(pos.x - x, pos.z - z) < 0.4) return { x: pos.x, z: pos.z };
    }
    return { x: cx + 1.6, z: cz + 1.6 };
  }

  /* ═══════════════════════ 支援呼叫 ═══════════════════════ */
  _isAlly() { return ((this.player && this.player.team) || 'T') === 'T'; }

  supportInfo(id) {
    const def = SUPPORT_LIST.find((s) => s.id === id); if (!def) return null;
    const cd = this.cd[id] || 0;
    const enough = this.support >= def.pt;
    return { def, cd, enough, ok: this.enabled && this._isAlly() && enough && cd <= 0 && this.player && this.player.alive };
  }

  callSupport(id) {
    if (!this.enabled) return { ok: false, why: 'T 产业系统未启用' };
    if (!this._isAlly()) return { ok: false, why: '只有 T 阵营可以呼叫组织支援' };
    const info = this.supportInfo(id); if (!info) return { ok: false, why: '未知支援类型' };
    const { def, cd, enough } = info;
    if (!this.player.alive) return { ok: false, why: '阵亡状态无法呼叫支援' };
    if (!enough) { this.hud.notify(`⚡ 支援点不足：需要 ${def.pt}，当前 ${Math.floor(this.support)}`, 'warn'); this.sfx.play('deny', { vol: 0.6 }); return { ok: false, why: '支援点不足' }; }
    if (cd > 0) { this.hud.notify(`⏳ 「${def.name}」冷却中（${Math.ceil(cd)} 秒）`, 'warn'); this.sfx.play('deny', { vol: 0.6 }); return { ok: false, why: '冷却中' }; }
    const res = this['_sup_' + id]();
    if (res && res.ok === false) { this.hud.notify(res.why || '呼叫失败', 'warn'); this.sfx.play('deny', { vol: 0.6 }); return res; }
    this.support = Math.max(0, this.support - def.pt);
    this.cd[id] = def.cd;
    this.stats.calls++;
    this.sfx.play('buy', { vol: 0.6 });
    this._renderHud(); if (this.isOpen) this._livePanel();
    return { ok: true, id };
  }

  _sup_ammo() {
    const p = this.player; if (p.resupply) p.resupply();
    if (this.items && this.items.inv) { this.items.inv.add('bandage', 2); }
    this.hud.notify('📦 组织送来弹药补给：备弹补满 · 绷带 +2', 'kill');
    return { ok: true };
  }
  _sup_medic() {
    const p = this.player;
    if (p.applyHeal) p.applyHeal(100, 25); else { p.hp = 100; p.armor = Math.min(100, (p.armor || 0) + 25); if (this.hud.setVital) this.hud.setVital(p.hp, p.armor, p.helmet); }
    for (const sid of ['bleed', 'burn', 'poison', 'frost', 'choke', 'stun', 'concuss']) { try { p.cureStatus(sid, true); } catch (e) {} }
    if (this.items && this.items.inv) this.items.inv.add('medkit', 1);
    if (this.effects && this.effects.healPuff && p.pos) this.effects.healPuff([p.pos.x, p.pos.y + 1.0, p.pos.z]);
    this.hud.notify('✚ 组织战地医疗：生命回满 · 护甲 +25 · 急救包 +1', 'kill');
    return { ok: true };
  }
  _sup_squad() {
    const made = this._spawnSquad(3, this.t);
    if (!made) return { ok: false, why: `援军已满（最多 ${MAX_SQUADS} 人）` };
    this.hud.notify(`🎖 铁血雇佣兵 ×${made} 已到场：跟随你并自动向警察开火`, 'kill');
    return { ok: true };
  }
  _sup_arms() {
    const p = this.player;
    const fwd = p.getForward ? p.getForward(new THREE.Vector3()) : { x: 0, z: -1 };
    let x = p.pos.x + fwd.x * 3.8, z = p.pos.z + fwd.z * 3.8;
    if (this.map.collideXZ) { const pos = { x, y: p.pos.y, z }; this.map.collideXZ(pos, 0.6, 1.8, 0.35); x = pos.x; z = pos.z; }
    let y = p.pos.y; if (this.map.floorHeight) { const fy = this.map.floorHeight(x, z, 0.5, p.pos.y + 1.2); if (fy > -1000 && Math.abs(fy - p.pos.y) < 4) y = fy; }
    const grp = new THREE.Group(); grp.position.set(x, y, z);
    const crateM = this._mat(0x3a2f22, 0x000000, { roughness: 0.8 }), bandM = new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.92, 0.92), crateM); box.position.y = 0.5; grp.add(box);
    for (const bx of [-0.52, 0.52]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.96, 0.96), bandM); b.position.set(bx, 0.5, 0); grp.add(b); }
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 0.98), bandM); lid.position.y = 1.0; grp.add(lid);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.6, side: THREE.DoubleSide, toneMapped: false, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.0, 28), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; grp.add(ring);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xff9a4d, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 26, 12, 1, true), beamMat); beam.position.y = 13.2; grp.add(beam);
    this.group.add(grp);
    this.drops.push({ x, y, z, group: grp, ring, beam, t: 0, opened: false });
    if (this.effects && this.effects.smokeCloud) this.effects.smokeCloud([x, y + 0.5, z], 1.8, 3);
    this.sfx.spatial('explosion', x, y + 0.5, z, { vol: 0.45, maxDist: 80 });
    this.hud.notify('🧨 军火空投已落地 —— 走近补给箱按 F 拾取（AK-47 · 防弹插板 · 弹药）', 'kill');
    return { ok: true };
  }
  _sup_strike() {
    const p = this.player;
    const cands = [];
    if (this.police && this.police.enabled) {
      for (const c of this.police.cops) { const r = c.r; if (!r.alive) continue; const d = Math.hypot(r.x - p.pos.x, r.z - p.pos.z); if (d < 65) cands.push({ x: r.x, z: r.z, d }); }
      for (const car of this.police.cars) { if (car.gone) continue; const d = Math.hypot(car.x - p.pos.x, car.z - p.pos.z); if (d < 65) cands.push({ x: car.x, z: car.z, d: d + 1.5 }); }
    }
    cands.sort((a, b) => a.d - b.d);
    const targets = [];
    for (const c of cands) { if (targets.length >= 2) break; if (targets.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < 7)) continue; targets.push(c); }
    if (!targets.length) return { ok: false, why: '65m 内没有可打击的警察 / 警车目标' };
    for (const tg of targets) {
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * TAU, rr = i === 0 ? 0.4 : Math.random() * 2.6;
        this.strikes.push({ x: tg.x + Math.cos(a) * rr, z: tg.z + Math.sin(a) * rr, t: this.t + 0.9 + i * 0.55 });
      }
    }
    this.hud.notify(`💥 火力覆盖已呼叫：${this.strikes.length} 发迫击炮弹 0.9 秒后落下 —— 离开目标点！`, 'kill');
    return { ok: true };
  }

  _explode(x, z) {
    if (this.effects && this.effects.explosion) this.effects.explosion([x, 0.35, z], 7.5);
    if (this.sfx && this.sfx.spatial) this.sfx.spatial('explosion', x, 1.0, z, { vol: 1, maxDist: 180 });
    const p = this.player; const dp = Math.hypot(p.pos.x - x, p.pos.z - z);
    if (this.effects) this.effects.shake = Math.max(this.effects.shake || 0, Math.max(0, 0.85 * (1 - dp / 55)));
    if (this.police && this.police.enabled) {
      for (const c of this.police.cops) {
        const r = c.r; if (!r.alive) continue;
        const d = Math.hypot(r.x - x, r.z - z);
        if (d < 8.5) {
          const res = this.remote.soloDamage(r.id, SHELL_DMG, { ally: true, part: 'body', dir: { x: (r.x - x) / (d || 1), y: 0.45, z: (r.z - z) / (d || 1) } });
          this._allyKillCheck(res, '炮火覆盖', r);
        }
      }
    }
    if (p.alive && dp < 8) this._hurtPlayer(34, 'T 炮火支援', x, z);
  }

  /* ═══════════════════════ 事件：T 组织记功 ═══════════════════════ */
  addRep(kind) {
    if (!this.enabled || !this._isAlly()) return;
    let s = 0, f = 0, msg = '';
    if (kind === 'cop') { s = 6; f = 120; this.stats.copKills++; msg = '☠ T 组织记功：击毙警察'; }
    else if (kind === 'npc') { s = 2; f = 40; this.stats.npcKills++; msg = '☠ T 组织记功：制造混乱'; }
    else return;
    this.support = Math.min(this.supportMax, this.support + s); this.lifetime += s; this.funds += f;
    this._updateTier();
    this.hud.notify(`${msg} · 支援 +${s} · 产业资金 +$${f}`, 'kill');
    this._renderHud(); if (this.isOpen) this._livePanel();
  }

  // CT 突袭：对据点核心造成伤害
  damageIndustry(ind, dmg) {
    if (!ind || ind.down) return { ok: false, why: '该产业已经瘫痪' };
    ind.hp = Math.max(0, ind.hp - dmg); ind.lastHit = this.t; ind.raids++;
    this.sfx.play('break_metal', { vol: 0.8 });
    if (ind.hp <= 0) {
      ind.down = true; ind.downT = 0; this.stats.raids++;
      this._setIndustryLook(ind, false);
      this.hud.notify(`💥 「${ind.name}」产业核心被摧毁 → 瘫痪！停产停支援（15 秒后抢修恢复）`, 'kill');
      if (this.effects && this.effects.explosion) this.effects.explosion([ind.x, ind.y + 1.0, ind.z + 0.5], 5);
      return { ok: true, down: true };
    }
    this.hud.notify(`💣 「${ind.name}」核心受损 −${dmg}（剩余 ${Math.ceil(ind.hp)}/${ind.hpMax}）`, 'warn');
    this._setIndustryLook(ind, true);
    return { ok: true, down: false };
  }

  /* ═══════════════════════ 世界交互（F）：拾取空投 / 突袭核心 ═══════════════════════ */
  _nearDrop(pos, maxD = 2.8) {
    let best = null, bd = maxD * maxD;
    for (const d of this.drops) { if (d.opened) continue; const d2 = (d.x - pos.x) ** 2 + (d.z - pos.z) ** 2; if (d2 < bd && Math.abs(d.y - pos.y) < 2.6) { bd = d2; best = d; } }
    return best;
  }
  _nearCore(pos, maxD = 4.6) {
    if (this._isAlly()) return null;
    let best = null, bd = maxD * maxD;
    for (const ind of this.industries) {
      const [cx, cz] = this._loc(ind.x, ind.z, ind.yaw, 0, 2.4);
      const d2 = (cx - pos.x) ** 2 + (cz - pos.z) ** 2;
      if (d2 < bd && Math.abs(ind.y - pos.y) < 3) { bd = d2; best = ind; }
    }
    return best;
  }
  promptText() {
    if (!this.enabled) return '';
    const p = this.player; if (!p || !p.alive) return '';
    const d = this._nearDrop(p.pos); if (d) return '🧨 拾取军火空投（F：AK-47 · 防弹插板 · 弹药）';
    const ind = this._nearCore(p.pos);
    if (ind) return ind.down ? `🏭 「${ind.name}」已瘫痪 · 等待组织抢修` : `💣 突袭「${ind.name}」产业核心（F：破坏 150 HP）`;
    return '';
  }
  tryUse() {
    if (!this.enabled) return false;
    const p = this.player; if (!p || !p.alive) return false;
    const d = this._nearDrop(p.pos);
    if (d) {
      d.opened = true; this.group.remove(d.group);
      const i = this.drops.indexOf(d); if (i >= 0) this.drops.splice(i, 1);
      this._giveWeapon('ak47');
      p.armor = Math.min(100, (p.armor || 0) + 50); if (this.hud.setVital) this.hud.setVital(p.hp, p.armor, p.helmet);
      if (this.items && this.items.inv) { this.items.inv.add('bandage', 2); this.items.inv.add('ammo_762', 2); }
      this.sfx.play('pickup', { vol: 0.85 });
      this.hud.notify('🧨 打开军火空投：AK-47 + 满备弹 · 防弹护甲 +50 · 绷带 +2', 'kill');
      return true;
    }
    const ind = this._nearCore(p.pos);
    if (ind) {
      if (ind.down) { this.hud.notify(`「${ind.name}」已瘫痪，等待抢修`, 'info'); this.sfx.play('deny', { vol: 0.5 }); return true; }
      this.damageIndustry(ind, 150);
      if (this.isOpen) this._livePanel();
      return true;
    }
    return false;
  }
  _giveWeapon(id) {
    const p = this.player, def = WEAPONS[id]; if (!p || !def || !p.loadout) return false;
    const slot = def.slot === 'secondary' ? 'secondary' : 'primary';
    const reserve = p.maxReserve ? p.maxReserve(def) : (def.reserve || 90);
    p.loadout[slot] = { id, mag: def.mag, reserve };
    if (p.switchTo) p.switchTo(slot, true);
    return true;
  }

  /* ═══════════════════════ HUD 小面板（右上角常驻） ═══════════════════════ */
  _buildDom() {
    const host = document.getElementById('hud') || document.body;
    const hud = document.createElement('div'); hud.id = 'terror-hud'; hud.className = 'hidden';
    hud.innerHTML = `
      <div class="th-head"><span class="th-ico">☠</span><span class="th-title">T 产业网络</span><em id="th-tier">街头帮派</em><span class="th-key">K 支援</span></div>
      <div class="th-row"><span>💰 产业资金</span><b id="th-funds">$0</b></div>
      <div class="th-row"><span>⚡ 支援点</span><b id="th-sup">0 / 200</b></div>
      <div class="th-bar"><i id="th-supbar"></i></div>
      <div class="th-row th-sub"><span>🏭 运营 <b id="th-ind">8/8</b></span><span>🎖 援军 <b id="th-squad">0</b></span><span>🛡 守卫 <b id="th-guard">16</b></span></div>`;
    host.appendChild(hud);
    this.elHud = hud;
    this.elHudRefs = { tier: hud.querySelector('#th-tier'), funds: hud.querySelector('#th-funds'), sup: hud.querySelector('#th-sup'), bar: hud.querySelector('#th-supbar'), ind: hud.querySelector('#th-ind'), squad: hud.querySelector('#th-squad'), guard: hud.querySelector('#th-guard') };

    const el = document.createElement('div'); el.id = 'terror-panel'; el.className = 'hidden';
    el.innerHTML = `
      <div class="tg-head">
        <div class="tg-who"><span class="tg-ico">☠</span><div><b>T 组织 · 产业网络</b><em id="tg-tier">街头帮派 · 产出 ×1.00</em></div></div>
        <div class="tg-chips">
          <span class="tg-chip tg-funds" id="tg-funds">💰 产业资金 $0</span>
          <span class="tg-chip tg-sup" id="tg-sup">⚡ 支援点 0 / 200</span>
        </div>
        <button type="button" id="tg-close" title="关闭（ESC / K）">✕ ESC</button>
      </div>
      <div class="tg-desc" id="tg-desc"></div>
      <h5>🏭 产业据点（每处 2 名铁血守卫 · 持续产出产业资金与支援点 · CT 可突袭核心）</h5>
      <div class="tg-grid" id="tg-grid"></div>
      <h5>📡 呼叫支援（消耗支援点 · 组织派人送钱送枪送命）</h5>
      <div class="tg-support" id="tg-support"></div>`;
    document.body.appendChild(el);
    this.el = {
      root: el, tier: el.querySelector('#tg-tier'), funds: el.querySelector('#tg-funds'), sup: el.querySelector('#tg-sup'),
      desc: el.querySelector('#tg-desc'), grid: el.querySelector('#tg-grid'), support: el.querySelector('#tg-support'),
    };
    el.addEventListener('click', (ev) => {
      const t = ev.target;
      if (t.closest('#tg-close')) { this.close(); return; }
      const btn = t.closest('.tg-sup-btn'); if (btn) { this.callSupport(btn.dataset.id); this.render(); return; }
    });
  }

  _renderHud() {
    const h = this.elHud; if (!h) return;
    if (!this.enabled) { h.classList.add('hidden'); return; }
    h.classList.remove('hidden');
    h.classList.toggle('ct', !this._isAlly());
    const T = TIER_INFO[Math.max(0, this.tier)] || TIER_INFO[0];
    const R = this.elHudRefs;
    R.tier.textContent = T.name + ' ×' + T.mul.toFixed(2);
    R.funds.textContent = '$' + Math.floor(this.funds).toLocaleString('en-US');
    R.sup.textContent = `${Math.floor(this.support)} / ${this.supportMax}`;
    R.bar.style.width = Math.round(this.support / this.supportMax * 100) + '%';
    const up = this.industries.filter((i) => !i.down).length;
    R.ind.textContent = `${up}/${this.industries.length}`;
    R.ind.parentElement.classList.toggle('bad', up < this.industries.length);
    R.squad.textContent = this.squads.length;
    R.guard.textContent = this.guards.filter((g) => g.r.alive).length;
  }

  /* ═══════════════════════ 面板（K） ═══════════════════════ */
  open() {
    if (this.isOpen || !this.enabled) return false;
    this.isOpen = true;
    if (this.hud && this.hud.closeBuy) this.hud.closeBuy();
    this.el.root.classList.remove('hidden');
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    this.sfx.play('click', { vol: 0.6 });
    this.render();
    return true;
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false; this.el.root.classList.add('hidden');
    this.sfx.play('click', { vol: 0.45 });
    if (this.onClose) this.onClose();
  }
  toggle() { if (this.isOpen) this.close(); else this.open(); }

  render() {
    if (!this.isOpen) return;
    const E = this.el, T = TIER_INFO[Math.max(0, this.tier)] || TIER_INFO[0];
    const allied = this._isAlly();
    E.tier.textContent = `${T.name} · 产出 ×${T.mul.toFixed(2)} · 累计支援 ${Math.floor(this.lifetime)}`;
    E.funds.textContent = `💰 产业资金 $${Math.floor(this.funds).toLocaleString('en-US')}`;
    E.sup.textContent = `⚡ 支援点 ${Math.floor(this.support)} / ${this.supportMax}`;
    E.desc.textContent = allied
      ? `T 组织在全岛经营 8 处产业：兵工厂、药厂、走私码头、地下钱庄、暗网网吧、改装车行、私兵营、伪造工坊。产业每分钟产出「产业资金」与「支援点」，被通缉时支援点产出 +25%。击杀警察（+6⚡/$120）和市民（+2⚡/$40）、或让援军 / 守卫 / 炮火击毙警察（+3⚡/$90）都能立功。按 K 关闭后继续行动。`
      : `你现在是 CT 阵营：这些产业属于 T 组织（敌对）。靠近据点守卫会被攻击；走到据点正前方的核心终端按 F 破坏（150 HP/次），打瘫后该产业停产停支援，15 秒后抢修恢复。`;
    E.grid.innerHTML = this.industries.map((ind) => {
      const hpPct = Math.max(0, Math.min(100, ind.hp / ind.hpMax * 100));
      const st = ind.down ? '<span class="tg-state down">瘫痪</span>' : (ind.hp < ind.hpMax ? '<span class="tg-state hurt">遇袭</span>' : '<span class="tg-state ok">运营中</span>');
      const mul = T.mul;
      return `<div class="tg-ind${ind.down ? ' down' : ''}" style="--c:${ind.color}">
        <div class="tg-ind-top"><span class="tg-ind-ico">${ind.icon}</span><div class="tg-ind-name"><b>${esc(ind.name)}</b><em>${esc(ind.en)}</em></div>${st}</div>
        <div class="tg-ind-meta"><span>💰 $${Math.round(ind.tpl.funds * mul)}/分</span><span>⚡ ${(ind.tpl.sup * mul).toFixed(1)}/分</span><span>🛡 守卫 ${ind.guardAlive}/${GUARDS_PER}</span></div>
        <div class="tg-hp"><i style="width:${hpPct}%"></i></div>
        <div class="tg-ind-sub">${esc(ind.tpl.desc)}</div>
      </div>`;
    }).join('');
    E.support.innerHTML = SUPPORT_LIST.map((s) => {
      const info = this.supportInfo(s.id);
      const cd = info ? info.cd : 0;
      const ok = allied && info && info.ok;
      const why = !allied ? '仅 T 阵营' : (cd > 0 ? `冷却 ${Math.ceil(cd)}s` : (!info.enough ? `支援点不足（需 ${s.pt}）` : ''));
      return `<button type="button" class="tg-sup-btn${ok ? '' : ' no'}" data-id="${s.id}" title="${esc(why || '点击呼叫')}">
        <span class="tg-sup-ico">${s.icon}</span>
        <span class="tg-sup-main"><b>${esc(s.name)}</b><em>${esc(s.desc)}</em></span>
        <span class="tg-sup-cost">${s.pt} ⚡${cd > 0 ? `<i>CD ${Math.ceil(cd)}s</i>` : (why ? `<i>${esc(why)}</i>` : '<i>就绪</i>')}</span>
      </button>`;
    }).join('');
  }

  // 面板打开时的轻量刷新（只改数值 / 按钮可用态，不重建 DOM）
  _livePanel() {
    if (!this.isOpen) return;
    const E = this.el, T = TIER_INFO[Math.max(0, this.tier)] || TIER_INFO[0];
    E.funds.textContent = `💰 产业资金 $${Math.floor(this.funds).toLocaleString('en-US')}`;
    E.sup.textContent = `⚡ 支援点 ${Math.floor(this.support)} / ${this.supportMax}`;
    E.tier.textContent = `${T.name} · 产出 ×${T.mul.toFixed(2)} · 累计支援 ${Math.floor(this.lifetime)}`;
    for (const b of E.support.querySelectorAll('.tg-sup-btn')) {
      const info = this.supportInfo(b.dataset.id); if (!info) continue;
      const s = info.def;
      b.classList.toggle('no', !info.ok);
      const cd = info.cd;
      const why = cd > 0 ? `冷却 ${Math.ceil(cd)}s` : (!info.enough ? `支援点不足（需 ${s.pt}）` : '');
      const i = b.querySelector('.tg-sup-cost i');
      if (i) i.textContent = cd > 0 ? `CD ${Math.ceil(cd)}s` : (why || '就绪');
    }
    let k = 0;
    for (const card of E.grid.querySelectorAll('.tg-ind')) {
      const ind = this.industries[k++]; if (!ind) continue;
      const bar = card.querySelector('.tg-hp i'); if (bar) bar.style.width = Math.max(0, Math.min(100, ind.hp / ind.hpMax * 100)) + '%';
      const st = card.querySelector('.tg-state');
      if (st) { st.className = 'tg-state ' + (ind.down ? 'down' : (ind.hp < ind.hpMax ? 'hurt' : 'ok')); st.textContent = ind.down ? '瘫痪' : (ind.hp < ind.hpMax ? '遇袭' : '运营中'); }
    }
  }
}
