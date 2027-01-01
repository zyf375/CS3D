// ═══════════════════════════════════════════════════════════
// v4.9：赛博朋克城市层（纯视觉/导视强化，不改任何碰撞体、建筑选址、 loot / NPC 坐标）
//   · 错落天际线：每栋楼按名称哈希分配「楼冠」——尖塔 / 全息广告牌框 / 霓虹光环 / 机械阁楼 / 双角灯塔，
//     叠加立面转角霓虹立柱 + 腰线灯带 + 女儿墙灯带（全部合批 1 个 InstancedMesh）
//   · 赛博朋克招牌：楼侧竖向霓虹汉字招牌（义体诊所 / 数据港 / 梦境 24H …）+ 高层动态 LED 巨幕
//   · 天空层：空中车流（6 条天轨 · 12 辆发光飞行车）
//   · 氛围层：黄昏紫红雾 + 洋红/青蓝霓虹雨（700 条雨丝跟随镜头）+ 湿滑路面霓虹倒影
//   · 规划导视：5×5 路口双语路牌 + 中央路口 4 面动态指路牌（自动取最近医院 / 派出所 / 银行 / 军械店 / 购物中心 / 加油站）
//               + 6 条功能建筑全息光柱（空中远距离可见）
//   · 氛围光照：黄昏天空 / 低角度暖阳 / 紫色环境光 / Bloom 增强（沿用引擎 sunDir 阴影跟随）
// 接口：buildCyberpunk(map, scene, engine) → { update(dt, t, camera) }
// ═══════════════════════════════════════════════════════════
import * as THREE from 'three';

const DEG = Math.PI / 180;
const FONT = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",system-ui,sans-serif';
const NEON_PAL = ['#3ee6ff', '#ff3d81', '#b86bff', '#ffc23d', '#7dffb0', '#ff7a45', '#4d9bff', '#ff5ad8'];

// 赛博朋克广告：{ t 大字, s 副标, c 主色, b 底色, k 风格 }
const ADS = [
  { t: '义体诊所', s: 'CYBER CLINIC · 24H', c: '#ff3d9a', b: '#150a24' },
  { t: '数据港', s: 'DATA HARBOR · 数据交易', c: '#3ee6ff', b: '#07121e' },
  { t: '梦境贩卖', s: 'DREAM MARKET · 今夜入梦', c: '#b86bff', b: '#10061e' },
  { t: '霓虹拉面', s: 'NEON RAMEN · 深夜食堂', c: '#ff5a3c', b: '#1c0a08' },
  { t: '脑机接口', s: 'NEURAL LINK · 升级你的大脑', c: '#7dffb0', b: '#06160f' },
  { t: '无人机速递', s: 'DRONE EXPRESS · 30 分钟必达', c: '#ffc23d', b: '#1a1206' },
  { t: '零重力酒吧', s: 'ZERO-G BAR · 失重之夜', c: '#4d9bff', b: '#080f22' },
  { t: '电子乐园', s: 'ELECTRIC PARADISE', c: '#ff5ad8', b: '#160826' },
  { t: '全息剧场', s: 'HOLO THEATER · 今夜开演', c: '#3ee6ff', b: '#0a0a1c' },
  { t: '夜之城速运', s: 'NIGHT CITY COURIER', c: '#ff7a45', b: '#170c06' },
  { t: '机械义肢', s: 'PROSTHETICS · 重塑身体', c: '#e8f1ff', b: '#0b1220' },
  { t: '不夜城', s: 'THE CITY NEVER SLEEPS', c: '#ff3d81', b: '#140616' },
];

// 路名（与 map.js 的 ROAD_C = [-60,-30,0,30,60] 对应）
const ROAD_NS = [
  { cn: '霓虹大道', en: 'NEON AVE', c: '#ff3d81' },
  { cn: '数据港路', en: 'DATA HARBOR RD', c: '#3ee6ff' },
  { cn: '中央大道', en: 'CENTRAL AVE', c: '#ffc23d' },
  { cn: '量子街', en: 'QUANTUM ST', c: '#b86bff' },
  { cn: '东岸大道', en: 'EAST BAY AVE', c: '#4d9bff' },
];
const ROAD_EW = [
  { cn: '北环线', en: 'NORTH LOOP', c: '#3ee6ff' },
  { cn: '星港路', en: 'STARPORT RD', c: '#7dffb0' },
  { cn: '世纪大道', en: 'CENTURY AVE', c: '#ff5ad8' },
  { cn: '南湾路', en: 'SOUTH BAY RD', c: '#ff7a45' },
  { cn: '海岸大道', en: 'COAST BLVD', c: '#3ee6ff' },
];
const ROAD_C = [-60, -30, 0, 30, 60];

// 导视目标（正则 → 名称 → 颜色）
const NAV_TARGETS = [
  { re: /医院/, label: '医院', color: '#5dff8a' },
  { re: /派出所/, label: '派出所', color: '#4da3ff' },
  { re: /银行/, label: '银行', color: '#ffd24a' },
  { re: /军械/, label: '军械店', color: '#ff8a4a' },
  { re: /购物中心/, label: '购物中心', color: '#ff5ad8' },
  { re: /加油站/, label: '加油站', color: '#ff4a4a' },
];

function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildCyberpunk(m, scene, engine) {
  const root = new THREE.Group(); root.name = 'cyberpunk';
  scene.add(root);
  const g2 = new THREE.Group(); g2.name = 'cyber-deco'; root.add(g2);   // 招牌 / 巨幕 / 路牌 / 光柱 / 车流 / 雨
  const stats = { buildings: 0, strips: 0, crowns: 0, signs: 0, screens: 0, boards: 0, beams: 0, cars: 0, reflects: 0, rain: 0, roadSigns: 0 };
  const B = (m.buildings || []).slice();

  /* ─────────────── 0. 氛围：赛博朋克黄昏夜空 + 紫红雾 + 霓虹雨 + Bloom ─────────────── */
  let skyDome = null;
  (function applyMood() {
    try {
      scene.fog = new THREE.FogExp2(0x2a1440, 0.00155);
      engine._fogDensity = 0.00155;
      const elev = 13, az = 158;
      const dir = new THREE.Vector3().setFromSphericalCoords(1, (90 - elev) * DEG, az * DEG);
      if (engine.sunDir) engine.sunDir.copy(dir);
      if (engine.sun) {
        engine.sun.color.set(0xff7a55); engine.sun.intensity = 1.85;
        engine.sun.position.copy(dir).multiplyScalar(85);
      }
      if (engine.hemi) { engine.hemi.color.set(0x6f63ff); engine.hemi.groundColor.set(0x2a1438); engine.hemi.intensity = 0.78; }
      // 隐藏引擎原版白昼 Sky，换成自绘赛博朋克夜空穹顶（深靛紫 → 地平线洋红辉光 + 星点）
      if (engine.sky) engine.sky.visible = false;
      scene.background = new THREE.Color(0x05030e);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          varying vec3 vDir;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          void main(){
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 top = vec3(0.012, 0.010, 0.055);
            vec3 mid = vec3(0.085, 0.030, 0.22);
            vec3 hor = vec3(0.52, 0.09, 0.40);
            vec3 glow = vec3(1.0, 0.32, 0.26);
            vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, h));
            c = mix(c, top, smoothstep(0.18, 0.62, h));
            c += glow * exp(-abs(h - 0.03) * 16.0) * 0.50;
            if (h < 0.0) c = mix(hor * 0.45, vec3(0.012, 0.008, 0.03), smoothstep(0.0, -0.3, h));
            // 星点
            vec2 uv = vec2(atan(d.z, d.x) * 40.0, h * 90.0);
            vec2 id = floor(uv);
            float rnd = hash(id);
            if (rnd > 0.9955 && h > 0.12) {
              vec2 f = fract(uv) - 0.5 - (vec2(hash(id + 1.3), hash(id + 2.7)) - 0.5) * 0.6;
              float st = smoothstep(0.22, 0.0, length(f));
              c += vec3(0.85, 0.9, 1.0) * st * (0.5 + 0.5 * hash(id + 5.1)) * smoothstep(0.12, 0.3, h);
            }
            gl_FragColor = vec4(c, 1.0);
          }`,
      });
      skyDome = new THREE.Mesh(new THREE.SphereGeometry(1250, 32, 20), skyMat);
      skyDome.frustumCulled = false; skyDome.renderOrder = -10; skyDome.name = 'cyber-sky';
      root.add(skyDome);
      engine.scene.environmentIntensity = 0.42;
      engine.renderer.toneMappingExposure = 1.06;
      if (engine.post && engine.post.bloom && engine.post.bloom.enabled) {
        engine.post.bloom.strength = Math.max(0.48, (engine.post.bloom.strength || 0.2));
        engine.post.bloom.radius = 0.65;
        engine.post.bloom.threshold = 0.70;
      }
    } catch (e) { console.warn('cyber mood', e); }
  })();

  /* ─────────────── 1. 全部楼栋：转角霓虹立柱 + 腰线 / 女儿墙灯带（InstancedMesh 合批） ─────────────── */
  const strips = [];   // {x,y,z,sx,sy,sz,c}
  const seen = new Set();
  const ALL = [];
  for (const b of B) {
    const k = `${b.x0},${b.z0},${b.x1},${b.z1}`;
    if (seen.has(k)) continue; seen.add(k);
    ALL.push({ x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1, h: b.h, H1: b.H1 || 4, accent: b.accent, rough: !!b.rough, bld: b });
  }
  for (const a of (m._blds || [])) {
    const k = `${a[0]},${a[1]},${a[2]},${a[3]}`;
    if (seen.has(k)) continue; seen.add(k);
    ALL.push({ x0: a[0], z0: a[1], x1: a[2], z1: a[3], h: a[4], H1: 4, accent: null, rough: false, bld: null });
  }
  stats.buildings = ALL.length;

  const pushStrip = (x, y, z, sx, sy, sz, c) => strips.push({ x, y, z, sx, sy, sz, c });
  for (const a of ALL) {
    const { x0, z0, x1, z1, h } = a;
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (w < 3 || d < 3 || h < 4.5) continue;
    const rid = hashStr(`${a.bld ? a.bld.name : 'tower'}:${Math.round(x0)},${Math.round(z0)}`);
    const c1 = a.accent || NEON_PAL[rid % NEON_PAL.length];
    const c2 = NEON_PAL[(rid >>> 4) % NEON_PAL.length];
    const yb = Math.min(a.H1 + 0.25, h - 0.8);
    // ① 四角竖向霓虹立柱
    const cw = Math.min(0.14, Math.max(0.07, w * 0.01));
    for (const [ox, px] of [[-1, x0 - 0.08], [1, x1 + 0.08]]) {
      for (const [oz, pz] of [[-1, z0 - 0.08], [1, z1 + 0.08]]) {
        pushStrip(px, (yb + h) / 2, pz, cw, h - yb, cw, (ox === oz) ? c1 : c2);
      }
    }
    // ② 女儿墙顶部灯带（四边）
    pushStrip(cx, h - 0.05, z0 - 0.09, w + 0.24, 0.10, 0.10, c1);
    pushStrip(cx, h - 0.05, z1 + 0.09, w + 0.24, 0.10, 0.10, c1);
    pushStrip(x0 - 0.09, h - 0.05, cz, 0.10, 0.10, d + 0.24, c1);
    pushStrip(x1 + 0.09, h - 0.05, cz, 0.10, 0.10, d + 0.24, c1);
    // ③ 底商檐口线（一层顶）
    const yCor = Math.min(a.H1 + 0.02, h - 0.4);
    pushStrip(cx, yCor, z0 - 0.08, w + 0.18, 0.08, 0.08, c2);
    pushStrip(cx, yCor, z1 + 0.08, w + 0.18, 0.08, 0.08, c2);
    pushStrip(x0 - 0.08, yCor, cz, 0.08, 0.08, d + 0.18, c2);
    pushStrip(x1 + 0.08, yCor, cz, 0.08, 0.08, d + 0.18, c2);
    // ④ 腰线灯带（越高层数越多）
    const bands = [];
    if (h - yb > 7) bands.push(h - (h - yb) * 0.38);
    if (h >= 24) bands.push(h - (h - yb) * 0.72);
    if (h >= 40) bands.push(h - (h - yb) * 0.18);
    for (const y of bands) {
      pushStrip(cx, y, z0 - 0.07, w + 0.16, 0.07, 0.07, c1);
      pushStrip(cx, y, z1 + 0.07, w + 0.16, 0.07, 0.07, c1);
      pushStrip(x0 - 0.07, y, cz, 0.07, 0.07, d + 0.16, c1);
      pushStrip(x1 + 0.07, y, cz, 0.07, 0.07, d + 0.16, c1);
    }
  }
  stats.strips = strips.length;
  if (strips.length) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const inst = new THREE.InstancedMesh(geo, mat, strips.length);
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    for (let i = 0; i < strips.length; i++) {
      const s = strips[i];
      dummy.position.set(s.x, s.y, s.z); dummy.scale.set(s.sx, s.sy, s.sz); dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, col.set(s.c));
    }
    inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.frustumCulled = false; inst.name = 'cyber-strips';
    root.add(inst);
  }

  /* ─────────────── 通用材质 / 纹理工具 ─────────────── */
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.55, metalness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1d2638, roughness: 0.22, metalness: 0.72, emissive: 0x0a1426, emissiveIntensity: 0.55 });
  const beaconList = [];   // 闪烁航空障碍灯 {x,y,z,r}

  const vertTexCache = new Map();
  function verticalSignTex(ad) {
    const key = ad.t + '|' + ad.c;
    if (vertTexCache.has(key)) return vertTexCache.get(key);
    const tex = m._canvasTex(192, 640, (ctx, W, H) => {
      ctx.fillStyle = ad.b; ctx.fillRect(0, 0, W, H);
      // 顶部 / 底部渐变亮带
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, ad.c + '33'); g.addColorStop(0.45, 'rgba(0,0,0,0)'); g.addColorStop(1, ad.c + '22');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = ad.c; ctx.lineWidth = 9; ctx.shadowColor = ad.c; ctx.shadowBlur = 22;
      ctx.strokeRect(10, 10, W - 20, H - 20);
      ctx.shadowBlur = 26;
      const chars = ad.t.split('');
      const fs = Math.min(112, Math.floor((H - 120) / chars.length));
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `900 ${fs}px ${FONT}`;
      const y0 = (H - 70) / 2 - ((chars.length - 1) * fs * 1.06) / 2;
      for (let i = 0; i < chars.length; i++) {
        ctx.shadowColor = ad.c; ctx.shadowBlur = 26;
        ctx.fillStyle = '#ffffff'; ctx.fillText(chars[i], W / 2, y0 + i * fs * 1.06);
        ctx.shadowBlur = 0; ctx.fillStyle = ad.c; ctx.globalAlpha = 0.5; ctx.fillText(chars[i], W / 2, y0 + i * fs * 1.06); ctx.globalAlpha = 1;
      }
      ctx.shadowBlur = 0; ctx.fillStyle = ad.c; ctx.font = `700 17px system-ui,sans-serif`;
      ctx.fillText(ad.s.split('·')[0].trim().slice(0, 14), W / 2, H - 30);
    });
    vertTexCache.set(key, tex); return tex;
  }

  // 横向全息广告板（楼冠广告框）
  const boardTexCache = new Map();
  function boardTex(ad) {
    const key = 'b|' + ad.t;
    if (boardTexCache.has(key)) return boardTexCache.get(key);
    const tex = m._canvasTex(512, 256, (ctx, W, H) => {
      ctx.fillStyle = ad.b; ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W * 0.5, H * 0.5, 10, W * 0.5, H * 0.5, W * 0.7);
      g.addColorStop(0, ad.c + '55'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 6) { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(0, y, W, 2); }
      ctx.strokeStyle = ad.c; ctx.lineWidth = 7; ctx.shadowColor = ad.c; ctx.shadowBlur = 18; ctx.strokeRect(9, 9, W - 18, H - 18);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = ad.c; ctx.shadowBlur = 24;
      ctx.fillStyle = '#ffffff'; ctx.font = `900 ${ad.t.length > 4 ? 78 : 96}px ${FONT}`;
      ctx.fillText(ad.t, W / 2, H * 0.43);
      ctx.shadowBlur = 0; ctx.fillStyle = ad.c; ctx.font = `700 24px system-ui,sans-serif`;
      ctx.fillText(ad.s, W / 2, H * 0.78);
    });
    boardTexCache.set(key, tex); return tex;
  }

  /* ─────────────── 2. 楼冠：错落天际线（5 种造型 + 高楼加高冠） ─────────────── */
  const crownObjs = [];    // {bld, group}
  function buildCrown(b, idx) {
    const { x0, z0, x1, z1, h } = b;
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (w < 3.5 || d < 3.5 || h < 5) return;
    const rnd = mulberry32(hashStr(`${b.name}|${Math.round(x0)}|${Math.round(z0)}|crown`));
    const accent = b.accent || NEON_PAL[idx % NEON_PAL.length];
    const ac = new THREE.Color(accent);
    const g = new THREE.Group(); g.name = 'crown:' + b.name;
    const neonMat = new THREE.MeshBasicMaterial({ color: ac, toneMapped: false });
    const inset = 1.35;
    const corners = [[x0 + inset, z0 + inset], [x1 - inset, z0 + inset], [x0 + inset, z1 - inset], [x1 - inset, z1 - inset]];
    const [px, pz] = corners[Math.floor(rnd() * 4) % 4];
    let typ = Math.floor(rnd() * 5);
    if (h < 9 && (typ === 2 || typ === 3)) typ = 1;         // 矮房只给广告框
    if (Math.min(w, d) < 7 && typ === 2) typ = 0;           // 太窄不放光环
    if (Math.min(w, d) < 7 && typ === 4) typ = 0;           // 太窄不放阁楼

    if (typ === 0) {
      // ① 尖塔 + 航空障碍灯
      const sh = 4.5 + rnd() * 6.5 + (h >= 24 ? 3 : 0);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.2, sh, 6), darkMat);
      mast.position.set(px, h + sh / 2, pz); g.add(mast);
      const ringM = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.5), neonMat); ringM.position.set(px, h + 0.5, pz); g.add(ringM);
      beaconList.push({ x: px, y: h + sh + 0.12, z: pz, r: 0.17 });
    } else if (typ === 1) {
      // ② 楼顶全息广告牌框（双柱 + 暗背板 + 霓虹边 + 双面广告画面）
      const alongX = rnd() < 0.5;
      const L = Math.min(alongX ? w : d, 8.4) * 0.62 + 1.2;
      const bh = Math.max(1.55, L * 0.44);
      const postH = 0.9 + rnd() * 0.9;
      const ad = ADS[Math.floor(rnd() * ADS.length)];
      const dir = alongX ? [1, 0] : [0, 1];
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, postH + 1.0, 0.14), darkMat);
        post.position.set(px + dir[0] * s * L * 0.34, h + (postH + 1.0) / 2, pz + dir[1] * s * L * 0.34); g.add(post);
      }
      const back = new THREE.Mesh(new THREE.BoxGeometry(alongX ? L : 0.12, bh, alongX ? 0.12 : L), darkMat);
      back.position.set(px, h + postH + bh / 2, pz); g.add(back);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.12, bh - 0.12), new THREE.MeshBasicMaterial({ map: boardTex(ad), toneMapped: false }));
      face.position.set(px, h + postH + bh / 2, pz + (alongX ? 0.08 : 0)); face.rotation.y = alongX ? 0 : Math.PI / 2; g.add(face);
      // 霓虹顶边
      const top = new THREE.Mesh(new THREE.BoxGeometry(alongX ? L + 0.1 : 0.14, 0.1, alongX ? 0.14 : L + 0.1), neonMat);
      top.position.set(px, h + postH + bh + 0.05, pz); g.add(top);
      stats.signs++;
    } else if (typ === 2) {
      // ③ 楼顶霓虹光环（悬浮环 + 两根支撑柱）
      const R = Math.min(4.2, Math.max(2.0, Math.min(w, d) * 0.3));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.085, 8, 36), neonMat);
      ring.rotation.x = Math.PI / 2; ring.position.set(cx, h + 2.9, cz); g.add(ring);
      for (const s of [-1, 1]) {
        const sup = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.9, 0.1), darkMat);
        sup.position.set(cx + s * R * 0.72, h + 1.45, cz); g.add(sup);
      }
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), neonMat); dot.position.set(cx, h + 2.9, cz); g.add(dot);
    } else if (typ === 3) {
      // ④ 巨型信号 spire：三脚架 + 多段环灯 + 高塔（超高层专属感）
      const sh = 7.5 + rnd() * 7 + (h >= 30 ? 5 : 0);
      const cxm = cx, czm = cz;
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, sh * 0.7, 5), darkMat);
        leg.position.set(cxm + Math.cos(a) * 0.55, h + sh * 0.35, czm + Math.sin(a) * 0.55); g.add(leg);
      }
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, sh, 6), darkMat);
      pole.position.set(cxm, h + sh / 2, czm); g.add(pole);
      for (let k = 0; k < 3; k++) {
        const rr = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 6, 16), neonMat);
        rr.rotation.x = Math.PI / 2; rr.position.set(cxm, h + sh * (0.42 + k * 0.2), czm); g.add(rr);
      }
      beaconList.push({ x: cxm, y: h + sh + 0.1, z: czm, r: 0.18 });
    } else {
      // ⑤ 机械阁楼（退台）+ 霓虹挑檐
      const bw = Math.min(w * 0.46, 4.4), bd = Math.min(d * 0.46, 4.4), bh = 2.0 + rnd() * 1.8;
      const ox = px < cx ? 1 : -1, oz = pz < cz ? 1 : -1;
      const bx = px + ox * bw * 0.5, bz = pz + oz * bd * 0.5;
      const box = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), glassMat);
      box.position.set(bx, h + bh / 2, bz); box.castShadow = true; g.add(box);
      const eave = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.3, 0.1, bd + 0.3), neonMat);
      eave.position.set(bx, h + bh + 0.05, bz); g.add(eave);
      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.92, 0.14, bd * 0.92), darkMat);
      roofCap.position.set(bx, h + bh + 0.16, bz); g.add(roofCap);
    }
    // 高层统一加「二次错落」：檐下挑出的霓虹雨棚圈（已在灯带中） + 楼名灯箱
    root.add(g); stats.crowns++;
    if (b) crownObjs.push({ bld: b, group: g });
  }
  B.forEach((b, i) => { try { buildCrown(b, i); } catch (e) { console.warn('crown', b.name, e); } });

  /* ─────────────── 3. 竖向霓虹招牌（挂壁刀旗式）+ 高层动态 LED 巨幕 ─────────────── */
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    const { x0, z0, x1, z1, h } = b;
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (w < 4 || d < 4 || h < 5.5) continue;
    const rnd = mulberry32(hashStr(`${b.name}|${Math.round(x0)}|${Math.round(z0)}|sign`));
    const H1 = b.H1 || 4;
    const nSigns = h >= 22 ? 2 : (h >= 9 ? 1 : (rnd() < 0.55 ? 1 : 0));
    for (let s = 0; s < nSigns; s++) {
      const ad = ADS[Math.floor(rnd() * ADS.length)];
      const side = Math.floor(rnd() * 4);   // 0 south(+z) 1 north(-z) 2 east(+x) 3 west(-x)
      const sh = Math.min(3.9, Math.max(2.2, h - 1.8));
      const y = s === 0 ? Math.min(h - 0.5 - sh / 2, H1 + 0.5 + sh / 2) : Math.min(h - 0.8 - sh / 2, H1 + (h - H1) * 0.62);
      if (y - sh / 2 < H1 - 0.3) continue;
      const sw = sh * 0.3;
      const planeMat = new THREE.MeshBasicMaterial({ map: verticalSignTex(ad), side: THREE.DoubleSide, toneMapped: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), planeMat);
      // 挂点：沿所在墙面偏移，招牌面垂直于墙面（朝街道纵深方向可见）
      const along = (rnd() < 0.5 ? -1 : 1) * 0.28;
      let mx, mz, rotY;
      if (side === 0) { mx = cx + w * along; mz = z1 + 0.62; rotY = Math.PI / 2; }
      else if (side === 1) { mx = cx + w * along; mz = z0 - 0.62; rotY = Math.PI / 2; }
      else if (side === 2) { mx = x1 + 0.62; mz = cz + d * along; rotY = 0; }
      else { mx = x0 - 0.62; mz = cz + d * along; rotY = 0; }
      mesh.position.set(mx, y, mz); mesh.rotation.y = rotY; g2.add(mesh);
      // 支架
      const br = new THREE.Mesh(new THREE.BoxGeometry(side < 2 ? sw + 0.1 : 0.7, 0.08, side < 2 ? 0.7 : sw + 0.1), darkMat);
      br.position.set(
        side === 0 ? mx : side === 1 ? mx : (side === 2 ? mx - 0.31 : mx + 0.31),
        y + sh / 2 + 0.06,
        side === 0 ? mz - 0.31 : side === 1 ? mz + 0.31 : mz,
      );
      g2.add(br);
      stats.signs++;
    }
  }

  /* ─────────────── 4. 高层动态 LED 巨幕（按楼高 Top 10） ─────────────── */
  const screens = [];
  {
    const tall = B.slice().sort((a, b) => b.h - a.h).filter(b => b.h >= 18 && (b.x1 - b.x0) >= 8 && (b.z1 - b.z0) >= 8).slice(0, 10);
    for (const b of tall) {
      const { x0, z0, x1, z1, h } = b, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H1 = b.H1 || 4;
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 288;
      const ctx = cv.getContext('2d');
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const sw = Math.min(15, Math.max(6, Math.min(w, d) * 0.55)), sh = sw * 0.5;
      const side = Math.floor(mulberry32(hashStr(b.name + 'scr'))() * 4);
      const y = H1 + (h - H1) * 0.58;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      // 背框
      const frame = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.5, sh + 0.5, 0.22), darkMat);
      if (side === 0) { plane.position.set(cx, y, z1 + 0.2); frame.position.set(cx, y, z1 + 0.08); }
      else if (side === 1) { plane.position.set(cx, y, z0 - 0.2); plane.rotation.y = Math.PI; frame.position.set(cx, y, z0 - 0.08); }
      else if (side === 2) { plane.position.set(x1 + 0.2, y, cz); plane.rotation.y = Math.PI / 2; frame.position.set(x1 + 0.08, y, cz); frame.rotation.y = Math.PI / 2; }
      else { plane.position.set(x0 - 0.2, y, cz); plane.rotation.y = -Math.PI / 2; frame.position.set(x0 - 0.08, y, cz); frame.rotation.y = Math.PI / 2; }
      g2.add(frame); g2.add(plane);
      const rnd = mulberry32(hashStr(b.name + 'scrf'));
      const frames = [];
      for (let k = 0; k < 3; k++) frames.push(ADS[Math.floor(rnd() * ADS.length)]);
      screens.push({ ctx, tex, frames, off: rnd() * 12, sw, sh, name: b.name });
      stats.screens++;
    }
  }
  function drawScreen(sc, t) {
    const { ctx, sw, sh } = sc;
    const W = 512, H = 288;
    const cyc = (t + sc.off) % 13.5;
    const ad = sc.frames[Math.floor(cyc / 4.5) % sc.frames.length];
    const local = cyc % 4.5;
    ctx.fillStyle = ad.b; ctx.fillRect(0, 0, W, H);
    // 背景光斑
    const g = ctx.createRadialGradient(W * (0.3 + 0.4 * ((t * 0.1) % 1)), H * 0.5, 12, W * 0.5, H * 0.5, W * 0.62);
    g.addColorStop(0, ad.c + '66'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 扫描线
    for (let y = (t * 90) % 8; y < H; y += 8) { ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(0, y, W, 2); }
    // 入场动画：文字自左滑入
    const k = Math.min(1, local / 0.6); const ease = 1 - Math.pow(1 - k, 3);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = ad.c; ctx.shadowBlur = 24; ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${ad.t.length > 4 ? 84 : 104}px ${FONT}`;
    ctx.fillText(ad.t, W / 2 + (1 - ease) * 90, H * 0.42);
    ctx.shadowBlur = 0; ctx.globalAlpha = ease; ctx.fillStyle = ad.c; ctx.font = `700 26px system-ui,sans-serif`;
    ctx.fillText(ad.s, W / 2, H * 0.76); ctx.globalAlpha = 1; ctx.restore();
    // 边框
    ctx.strokeStyle = ad.c; ctx.lineWidth = 6; ctx.globalAlpha = 0.85; ctx.strokeRect(6, 6, W - 12, H - 12); ctx.globalAlpha = 1;
    // 偶发闪烁
    if ((Math.floor(t * 20) % 97) === 0) { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(0, 0, W, H); }
    sc.tex.needsUpdate = true;
  }

  /* ─────────────── 5. 招牌组（竖向招牌 + 巨幕 + 路牌 + 指路牌 + 光柱）：建在一个总组 ─────────────── */
  // 注：g2 需在使用前创建 → 调整顺序（见下方 define）
  /* ─────────────── 6. 路口双语路牌（5×5 = 25 个路口）+ 中央路口动态指路牌 ×4 ─────────────── */
  const roadTexCache = new Map();
  function roadNameTex(cn, en, c) {
    const key = cn;
    if (roadTexCache.has(key)) return roadTexCache.get(key);
    const tex = m._canvasTex(512, 96, (ctx, W, H) => {
      ctx.fillStyle = '#050b14'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.strokeRect(5, 5, W - 10, H - 10);
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff'; ctx.font = `900 44px ${FONT}`; ctx.fillText(cn, 20, H * 0.5);
      ctx.fillStyle = c; ctx.font = `700 24px system-ui,sans-serif`; ctx.textAlign = 'right'; ctx.fillText(en, W - 18, H * 0.54);
    });
    roadTexCache.set(key, tex); return tex;
  }
  const plateGeo = new THREE.PlaneGeometry(2.0, 0.34);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.5, metalness: 0.7 });
  for (let ix = 0; ix < ROAD_C.length; ix++) {
    for (let iz = 0; iz < ROAD_C.length; iz++) {
      const rx = ROAD_C[ix], rz = ROAD_C[iz];
      const rb = mulberry32(hashStr(`rs|${rx}|${rz}`));
      const sx = rb() < 0.5 ? -1 : 1, sz = rb() < 0.5 ? -1 : 1;
      const px = rx + sx * 5.7, pz = rz + sz * 5.7;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 3.15, 6), poleMat);
      pole.position.set(px, 1.575, pz); g2.add(pole);
      const ns = ROAD_NS[ix], ew = ROAD_EW[iz];
      const p1 = new THREE.Mesh(plateGeo, new THREE.MeshBasicMaterial({ map: roadNameTex(ns.cn, ns.en, ns.c), side: THREE.DoubleSide, toneMapped: false }));
      p1.position.set(px, 2.9, pz); p1.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2; g2.add(p1);   // 南北向路牌：牌面朝东西
      const p2 = new THREE.Mesh(plateGeo, new THREE.MeshBasicMaterial({ map: roadNameTex(ew.cn, ew.en, ew.c), side: THREE.DoubleSide, toneMapped: false }));
      p2.position.set(px, 2.5, pz); p2.rotation.y = sz > 0 ? 0 : Math.PI; g2.add(p2);                    // 东西向路牌：牌面朝南北
      stats.roadSigns++;
    }
  }

  // 功能建筑查找（按名称正则）
  function nearestTarget(pos, re) {
    let best = null, bd = 1e9;
    for (const b of B) {
      if (!b.name || !re.test(b.name)) continue;
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      const dd = Math.hypot(cx - pos.x, cz - pos.z);
      if (dd < bd) { bd = dd; best = { name: b.name, x: cx, z: cz, dist: dd, b }; }
    }
    return best;
  }
  function dirArrow(dx, dz) {
    if (Math.abs(dx) > Math.abs(dz) * 1.15) return dx > 0 ? '→' : '←';
    return dz < 0 ? '↑' : '↓';
  }
  const dirPositions = [[5.7, 5.7], [-5.7, 5.7], [5.7, -5.7], [-5.7, -5.7]];
  for (const [bx, bz] of dirPositions) {
    const pos = { x: bx, z: bz };
    const rows = [];
    for (const t of NAV_TARGETS) {
      const hit = nearestTarget(pos, t.re);
      if (hit) rows.push({ label: t.label, name: hit.name, dist: Math.round(hit.dist), arrow: dirArrow(hit.x - bx, hit.z - bz), color: t.color });
    }
    if (!rows.length) continue;
    const tex = m._canvasTex(640, 420, (ctx, W, H) => {
      ctx.fillStyle = '#060a14'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#3ee6ff'; ctx.lineWidth = 8; ctx.shadowColor = '#3ee6ff'; ctx.shadowBlur = 16; ctx.strokeRect(8, 8, W - 16, H - 16); ctx.shadowBlur = 0;
      ctx.fillStyle = '#3ee6ff'; ctx.font = `900 34px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('城市导视', 28, 44);
      ctx.fillStyle = '#ffffff'; ctx.font = `700 22px system-ui,sans-serif`; ctx.fillText('CITY WAYFINDING', 190, 46);
      const n = Math.min(rows.length, 5); const rh = (H - 84) / n;
      for (let i = 0; i < n; i++) {
        const r = rows[i]; const y = 84 + rh * i + rh / 2;
        ctx.fillStyle = r.color; ctx.font = `900 40px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText(r.arrow, 26, y);
        ctx.fillStyle = '#ffffff'; ctx.font = `800 34px ${FONT}`; ctx.fillText(r.name.slice(0, 8), 84, y);
        ctx.fillStyle = r.color; ctx.font = `700 28px system-ui,sans-serif`; ctx.textAlign = 'right'; ctx.fillText(r.dist + 'm', W - 26, y);
        if (i < n - 1) { ctx.strokeStyle = 'rgba(62,230,255,0.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(22, 84 + rh * (i + 1)); ctx.lineTo(W - 22, 84 + rh * (i + 1)); ctx.stroke(); }
      }
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.77), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.3, 6), poleMat); pole.position.set(bx, 1.65, bz); g2.add(pole);
    const ry = Math.atan2(-bx, -bz);
    board.position.set(bx, 3.55, bz); board.rotation.y = ry; g2.add(board);
    // 背板放在牌面法线反方向 0.05m 处，避免遮住双面牌面
    const nx = Math.sin(ry), nz = Math.cos(ry);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.87, 0.06), darkMat);
    back.position.set(bx - nx * 0.05, 3.55, bz - nz * 0.05); back.rotation.y = ry; g2.add(back);
    const poleTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.78, 0.08), poleMat);
    poleTop.position.set(bx - nx * 0.1, 3.6, bz - nz * 0.1); poleTop.rotation.y = ry; g2.add(poleTop);
    stats.boards++;
  }

  /* ─────────────── 7. 功能建筑全息光柱（空中可见的导航信标） ─────────────── */
  const beams = [];
  const beamGeo = new THREE.CylinderGeometry(0.55, 1.1, 70, 12, 1, true);
  for (const t of NAV_TARGETS) {
    const hit = nearestTarget({ x: 0, z: 0 }, t.re);
    if (!hit) continue;
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(t.color), transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    const beam = new THREE.Mesh(beamGeo, mat);
    beam.position.set(hit.x, hit.b.h + 35.5, hit.z);
    beam.renderOrder = 3; beam.frustumCulled = false;
    g2.add(beam); beams.push({ mat, phase: beams.length * 1.3 });
    stats.beams++;
  }

  /* ─────────────── 8. 空中车流：6 条天轨 · 12 辆飞行车 ─────────────── */
  const cars = [];
  {
    const lanes = [
      { axis: 'z', c: -30, y: 27 }, { axis: 'z', c: 0, y: 34 }, { axis: 'z', c: 30, y: 29 },
      { axis: 'x', c: -30, y: 32 }, { axis: 'x', c: 0, y: 26 }, { axis: 'x', c: 30, y: 38 },
    ];
    const bodyGeo = new THREE.BoxGeometry(2.1, 0.42, 0.9);
    const lightGeo = new THREE.BoxGeometry(0.08, 0.14, 0.74);
    const tailGeo = new THREE.BoxGeometry(0.07, 0.12, 0.66);
    const glowGeo = new THREE.BoxGeometry(1.7, 0.05, 0.74);
    const rnd = mulberry32(20261231);
    for (const lane of lanes) {
      const n = 2;
      for (let k = 0; k < n; k++) {
        const dir = k === 0 ? 1 : -1;
        const accent = NEON_PAL[Math.floor(rnd() * NEON_PAL.length)];
        const g = new THREE.Group();
        const body = new THREE.Mesh(bodyGeo, darkMat); body.castShadow = false; g.add(body);
        const fl = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xdff6ff, toneMapped: false })); fl.position.x = 1.07; g.add(fl);
        const tl = new THREE.Mesh(tailGeo, new THREE.MeshBasicMaterial({ color: 0xff2040, toneMapped: false })); tl.position.x = -1.07; g.add(tl);
        const gl = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: accent, toneMapped: false })); gl.position.y = -0.26; g.add(gl);
        g.rotation.y = lane.axis === 'x' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? -Math.PI / 2 : Math.PI / 2);
        g2.add(g);
        cars.push({ g, lane, dir, pos: (rnd() * 2 - 1) * 150, speed: 20 + rnd() * 20, y: lane.y + (rnd() * 2 - 1) * 1.5 });
        stats.cars++;
      }
    }
  }

  /* ─────────────── 9. 湿滑路面霓虹倒影（加法混合渐变片，铺在主要路段） ─────────────── */
  const reflTex = m._canvasTex(128, 256, (ctx, W, H) => {
    const g = ctx.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, H * 0.55);
    g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.45, 'rgba(255,255,255,0.32)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  });
  {
    const rnd = mulberry32(99123);
    const geoS = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 44; i++) {
      const alongZ = rnd() < 0.5;
      const lane = ROAD_C[Math.floor(rnd() * ROAD_C.length)];
      const tPos = (rnd() * 2 - 1) * 58;
      const c = NEON_PAL[Math.floor(rnd() * NEON_PAL.length)];
      const wR = 2.2 + rnd() * 3.4, lR = 7 + rnd() * 9;
      const mat = new THREE.MeshBasicMaterial({ map: reflTex, color: new THREE.Color(c), transparent: true, opacity: 0.16 + rnd() * 0.16, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      const pl = new THREE.Mesh(geoS, mat);
      pl.rotation.x = -Math.PI / 2;
      pl.scale.set(wR, lR, 1);
      if (alongZ) { pl.position.set(lane + (rnd() * 2 - 1) * 1.4, 0.035, tPos); pl.rotation.z = 0; }
      else { pl.position.set(tPos, 0.035, lane + (rnd() * 2 - 1) * 1.4); pl.rotation.z = Math.PI / 2; }
      pl.renderOrder = 2;
      g2.add(pl); stats.reflects++;
    }
  }

  /* ─────────────── 10. 霓虹雨（700 条雨丝，跟随镜头） ─────────────── */
  const RN = 700;
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(RN * 6);
  const drops = [];
  {
    const rnd = mulberry32(4242);
    for (let i = 0; i < RN; i++) {
      drops.push({ x: (rnd() - 0.5) * 46, z: (rnd() - 0.5) * 46, y: rnd() * 20, len: 0.35 + rnd() * 0.5, sp: 15 + rnd() * 9 });
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    rainGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  }
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9fc8ff, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  rain.frustumCulled = false; rain.name = 'cyber-rain'; g2.add(rain);
  stats.rain = RN;

  /* ─────────────── 11. 闪烁航空障碍灯（共享材质 InstancedMesh） ─────────────── */
  let beaconMesh = null, beaconMat = null;
  if (beaconList.length) {
    beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2b55, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false });
    beaconMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 8), beaconMat, beaconList.length);
    const dm = new THREE.Object3D();
    for (let i = 0; i < beaconList.length; i++) {
      const b = beaconList[i];
      dm.position.set(b.x, b.y, b.z); dm.scale.setScalar(b.r); dm.updateMatrix();
      beaconMesh.setMatrixAt(i, dm.matrix);
    }
    beaconMesh.instanceMatrix.needsUpdate = true; beaconMesh.frustumCulled = false;
    g2.add(beaconMesh);
  }

  /* ─────────────── 运行更新 ─────────────── */
  let acc = 0, scrAcc = 0, colAcc = 0, lite = false;   // v4.36：lite = CPU 档不画雨丝
  const _c = new THREE.Color();
  function update(dt, t, camera) {
    dt = Math.min(dt || 0.016, 0.1);
    // ① 空中车流
    for (const c of cars) {
      c.pos += c.dir * c.speed * dt;
      if (c.pos > 170) c.pos = -170; else if (c.pos < -170) c.pos = 170;
      if (c.lane.axis === 'z') c.g.position.set(c.lane.c + (c.dir > 0 ? -1.8 : 1.8), c.y, c.pos);
      else c.g.position.set(c.pos, c.y, c.lane.c + (c.dir > 0 ? 1.8 : -1.8));
    }
    // ② 霓虹雨（相对镜头盒内下落）
    const cam = camera || (engine && engine.camera);
    if (skyDome && cam) skyDome.position.copy(cam.position);
    const cx = cam ? cam.position.x : 0, cy = cam ? cam.position.y : 1.7, cz = cam ? cam.position.z : 0;
    if (!lite) {   // v4.36：CPU 档（lite）不画雨丝 —— 700 条全屏叠加线段在软件渲染里是纯粹的填充率浪费
      for (let i = 0; i < RN; i++) {
        const d = drops[i];
        d.y -= d.sp * dt; if (d.y < 0) d.y += 20;
        const wx = cx + d.x + d.y * 0.12, wy = cy - 3 + (d.y - 7), wz = cz + d.z;
        const o = i * 6;
        rainPos[o] = wx; rainPos[o + 1] = wy; rainPos[o + 2] = wz;
        rainPos[o + 3] = wx + 0.04; rainPos[o + 4] = wy + d.len; rainPos[o + 5] = wz;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    // ③ LED 巨幕（~7fps 重绘）
    scrAcc += dt;
    if (scrAcc > 0.14) { scrAcc = 0; for (const sc of screens) drawScreen(sc, t); }
    // ④ 障碍灯闪烁 + 光柱呼吸
    if (beaconMat) beaconMat.opacity = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(t * 2.4)), 6);
    for (const b of beams) b.mat.opacity = 0.12 + 0.10 * (0.5 + 0.5 * Math.sin(t * 1.6 + b.phase));
    // ⑤ 建筑坍塌时隐藏其楼冠
    colAcc += dt;
    if (colAcc > 0.5) {
      colAcc = 0;
      for (const o of crownObjs) { if (o.bld && o.bld.collapsed && o.group.visible) o.group.visible = false; }
    }
  }
  // v4.36：CPU 档精简开关（隐藏雨丝并停止逐帧更新雨滴几何）
  function setLite(on) { lite = !!on; rain.visible = !lite; }
  return { root, update, stats, screens, cars, drops, strips, group: g2, setLite };
}
