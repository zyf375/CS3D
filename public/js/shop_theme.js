// v4.1 店铺主题系统：每家店独立招牌（图标 + 配色 + 造型 + 竖招 + 橱窗贴）、独立内饰方案（地板/天花/灯具/灯光色 + 专属陈设）、
//      独立 NPC 名单（店员制服色 + 本店专属顾客/顾客角色）。
//   ① addShopSignage(m, cfg)  —— 在建筑门头上方生成该店独立招牌（替换旧的统一粗糙招牌），并悬挂竖招 / 橱窗贴 / 灯带
//   ② SHOP_SPEC[id]           —— 32 家 services 店铺主题；LEGACY_SHOP[name] —— 环街 / 南湾 / 商场 / 加油站等既有店铺招牌主题
//   ③ npcStyleFor(role, idx, uni) —— 生成 remote.js 可识别的 NPC 造型串 'civilianN-uRRGGBB'（含制服色）
import * as THREE from 'three';

const FONT = '"Microsoft YaHei","PingFang SC",system-ui,sans-serif';
const _texCache = new Map();
function ctex(key, w, h, draw) {
  if (_texCache.has(key)) return _texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  _texCache.set(key, t); return t;
}
function hexA(hex, a) { const n = parseInt(hex.replace('#', ''), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }

/* ═══════════════════ 招牌画布（每种 style 造型完全不同） ═══════════════════ */
function signTexture(spec, vertical = false) {
  const key = 'sg:' + (vertical ? 'v:' : '') + spec.name + '|' + spec.style + '|' + spec.accent + '|' + (spec.bg || '') + '|' + spec.icon + '|' + (spec.tag || '');
  if (vertical) {
    return ctex(key, 160, 640, (g, W, H) => {
      const acc = spec.accent, bg = spec.bg || '#141a22';
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, hexA(acc, 0.35)); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, hexA(acc, 0.28)); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.strokeStyle = acc; g.lineWidth = 8; g.strokeRect(8, 8, W - 16, H - 16);
      g.strokeStyle = hexA('#ffffff', 0.55); g.lineWidth = 2; g.strokeRect(18, 18, W - 36, H - 36);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `64px ${FONT}`; g.fillText(spec.icon || '🏪', W / 2, 78);
      const chars = String(spec.name).replace(/\s+/g, '').split('');
      const fs = Math.min(78, Math.floor((H - 190) / Math.max(1, chars.length)));
      g.font = `900 ${fs}px ${FONT}`;
      chars.forEach((ch, i) => {
        const yy = 156 + i * fs * 1.02 + fs / 2;
        g.shadowColor = acc; g.shadowBlur = 18; g.fillStyle = '#ffffff'; g.fillText(ch, W / 2, yy);
      });
      g.shadowBlur = 0; g.fillStyle = acc; g.font = `700 18px ${FONT}`; g.fillText((spec.tag || 'OPEN').slice(0, 12), W / 2, H - 34);
    });
  }
  return ctex(key, 1024, 256, (g, W, H) => {
    const acc = spec.accent, bg = spec.bg || '#121821', style = spec.style || 'neon';
    // 底板
    if (style === 'lightbox') {
      const gr = g.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, acc); gr.addColorStop(0.55, '#ffffff'); gr.addColorStop(1, acc);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = hexA(acc, 0.25); for (let i = 0; i < 14; i++) g.fillRect(0, i * 20, W, 6);
    } else if (style === 'plaque') {
      g.fillStyle = '#2a2018'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#33261b' : '#2d2117'; g.fillRect(0, i * H / 6, W, H / 6 - 2); }
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,72,32,${0.08 + Math.random() * 0.16})`; g.beginPath(); g.arc(Math.random() * W, Math.random() * H, 6 + Math.random() * 22, 0, 7); g.fill(); }
      g.strokeStyle = '#c9a25a'; g.lineWidth = 10; g.strokeRect(10, 10, W - 20, H - 20);
      for (const [rx, ry] of [[28, 28], [W - 28, 28], [28, H - 28], [W - 28, H - 28]]) { g.fillStyle = '#e0b45a'; g.beginPath(); g.arc(rx, ry, 9, 0, 7); g.fill(); }
    } else if (style === 'led') {
      g.fillStyle = '#07090d'; g.fillRect(0, 0, W, H);
      for (let y = 10; y < H; y += 14) for (let x = 10; x < W; x += 14) { g.fillStyle = hexA(acc, 0.16); g.fillRect(x, y, 4, 4); }
      g.fillStyle = acc; g.fillRect(0, 0, W, 10); g.fillRect(0, H - 10, W, 10);
      for (let i = 0; i < 18; i++) { g.fillStyle = hexA('#ffffff', 0.6); g.fillRect(i * 60 + 10, 18, 28, 6); g.fillRect(i * 60 + 30, H - 24, 28, 6); }
    } else if (style === 'red') {
      g.fillStyle = '#7a1414'; g.fillRect(0, 0, W, H);
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,180,90,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#ffd34a'; g.lineWidth = 12; g.strokeRect(8, 8, W - 16, H - 16);
      for (let i = 0; i < 9; i++) { g.fillStyle = hexA('#ffd34a', 0.22); g.beginPath(); g.arc(60 + i * 114, H - 26, 14, 0, 7); g.fill(); }
    } else {
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, hexA(acc, 0.42)); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, hexA(acc, 0.38)); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.shadowColor = acc; g.shadowBlur = 26; g.strokeStyle = acc; g.lineWidth = 10; g.strokeRect(12, 12, W - 24, H - 24); g.shadowBlur = 0;
      g.strokeStyle = hexA('#ffffff', 0.35); g.lineWidth = 2; g.strokeRect(26, 26, W - 52, H - 52);
      g.fillStyle = hexA(acc, 0.14); g.fillRect(0, 0, W, 44); g.fillRect(0, H - 44, W, 44);
    }
    // 图标徽章（圆底）
    const bx = 118, by = H / 2;
    g.fillStyle = style === 'lightbox' ? 'rgba(0,0,0,0.78)' : hexA(acc, 0.9);
    g.beginPath(); g.arc(bx, by, 78, 0, 7); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); g.arc(bx, by, 78, 0, 7); g.stroke();
    g.font = `88px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(spec.icon || '🏪', bx, by + 4);
    // 中文店名
    const darkText = style === 'lightbox';
    const nameCol = style === 'plaque' ? '#f2dfae' : style === 'lightbox' ? '#131a22' : (style === 'red' || style === 'led') ? '#ffffff' : '#ffffff';
    g.textAlign = 'left';
    g.font = `900 ${Math.min(118, Math.floor(760 / Math.max(4, spec.name.length) * 1.05))}px ${FONT}`;
    if (style !== 'lightbox' && style !== 'plaque') { g.shadowColor = acc; g.shadowBlur = 22; }
    g.fillStyle = nameCol; g.fillText(spec.name, 222, H * 0.42);
    g.shadowBlur = 0;
    // 副标题 / 英文 tag
    g.font = `800 30px ${FONT}`;
    g.fillStyle = style === 'lightbox' ? '#1a2632' : style === 'plaque' ? '#d9b878' : acc;
    g.fillText((spec.tag || '').toUpperCase(), 226, H * 0.74);
    // 右侧「营业中」徽标 + 装饰线
    const badge = spec.badge || 'OPEN · 营业中';
    g.font = `800 24px ${FONT}`; g.textAlign = 'center';
    const bw = 176, bx2 = W - 40 - bw / 2;
    g.fillStyle = style === 'lightbox' ? '#14202c' : hexA(acc, 0.92); g.fillRect(bx2 - bw / 2, 34, bw, 40); g.fillRect(bx2 - bw / 2, H - 74, bw, 40);
    g.fillStyle = '#ffffff'; g.fillText('营业中 · OPEN', bx2, 55); g.fillText(spec.est || 'NEON CITY', bx2, H - 53);
    // 底纹点线
    if (style === 'neon') for (let i = 0; i < 20; i++) { g.fillStyle = hexA(acc, 0.55); g.fillRect(226 + i * 30, H - 34, 14, 4); }
  });
}

/* ═══════════════════ 在建筑门头安装独立招牌 + 竖招 + 橱窗贴 ═══════════════════ */
const _frameMats = new Map();
function fmat(color, o = {}) {
  const k = color + '|' + (o.ei || 0) + '|' + (o.rough ?? 0.5);
  if (_frameMats.has(k)) return _frameMats.get(k);
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.5, metalness: o.metal ?? 0.4, emissive: o.em ? color : 0x000000, emissiveIntensity: o.ei || 0 });
  _frameMats.set(k, m); return m;
}

export function addShopSignage(m, cfg) {
  const { x0, z0, x1, z1, H1, doorSide, doorWorld, name } = cfg;
  const spec0 = cfg.spec;
  if (!spec0) return null;
  const spec = spec0.name ? spec0 : { ...spec0, name: name || '商铺' };
  const g = m.group, W = x1 - x0, D = z1 - z0;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const accC = new THREE.Color(spec.accent || '#3ee6ff').getHex();
  // 门头中心
  const dh = doorWorld || { x: (x0 + x1) / 2, z: doorSide === 'south' ? z1 : doorSide === 'north' ? z0 : cz };
  if (doorSide === 'east' || doorSide === 'west') dh.x = doorSide === 'east' ? x1 : x0;
  else dh.z = doorSide === 'south' ? z1 : z0;
  const outX = doorSide === 'east' ? 1 : doorSide === 'west' ? -1 : 0;
  const outZ = doorSide === 'south' ? 1 : doorSide === 'north' ? -1 : 0;
  const yaw = doorSide === 'south' ? 0 : doorSide === 'north' ? Math.PI : doorSide === 'east' ? Math.PI / 2 : -Math.PI / 2;
  const along = (doorSide === 'east' || doorSide === 'west') ? 'z' : 'x';
  const wallSpan = along === 'x' ? W : D;
  const sw = Math.min(wallSpan * 0.66, 7.0), sh = sw * 0.25;
  const sy = Math.min(H1 + 0.72, (cfg.h || H1 + 2) - sh * 0.2);
  const style = spec.style || 'neon';
  const tex = signTexture(spec, false);
  const mat = style === 'neon' || style === 'led'
    ? new THREE.MeshBasicMaterial({ map: tex })
    : new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: style === 'lightbox' ? 0.85 : 0.35, roughness: style === 'plaque' ? 0.8 : 0.45 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), mat);
  const off = 0.16;
  face.position.set(dh.x + outX * off, sy, dh.z + outZ * off);
  face.rotation.y = yaw; g.add(face);
  // 招牌外框 + 顶部射灯 / 灯带
  const frameMat = style === 'plaque' ? fmat(0x2a2018, { rough: 0.8, metal: 0.1 }) : style === 'lightbox' ? fmat(0xf2f6fa, { rough: 0.4, metal: 0.3 }) : fmat(0x14181f, { rough: 0.45, metal: 0.6 });
  const ft = 0.14, fd = 0.18;
  const frameGrp = new THREE.Group(); frameGrp.position.set(dh.x + outX * (off - 0.05), sy, dh.z + outZ * (off - 0.05)); frameGrp.rotation.y = yaw; g.add(frameGrp);
  const fb = (w, h, d, px, py, pz, material = frameMat) => { const mm = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); mm.position.set(px, py, pz); mm.castShadow = true; frameGrp.add(mm); return mm; };
  fb(sw + 0.36, ft, fd + 0.1, 0, sh / 2 + ft / 2, -0.02); fb(sw + 0.36, ft, fd + 0.1, 0, -sh / 2 - ft / 2, -0.02);
  fb(ft, sh + 0.2, fd + 0.1, -sw / 2 - ft / 2, 0, -0.02); fb(ft, sh + 0.2, fd + 0.1, sw / 2 + ft / 2, 0, -0.02);
  // 发光灯带（霓虹/灯箱/LED 更亮；木牌换成两盏小射灯）
  if (style === 'plaque') {
    for (const s of [-1, 1]) {
      fb(0.34, 0.12, 0.4, s * sw * 0.3, sh / 2 + 0.28, 0.14, fmat(0xfff0c8, { ei: 1.4, rough: 0.4 }));
      const lampC = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.07), fmat(0x14181f)); lampC.position.set(s * sw * 0.3, sh / 2 + 0.14, 0.06); frameGrp.add(lampC);
    }
  } else {
    const stripMat = new THREE.MeshBasicMaterial({ color: accC });
    fb(sw + 0.1, 0.06, 0.06, 0, sh / 2 + ft + 0.05, 0.14, stripMat);
    fb(sw + 0.1, 0.06, 0.06, 0, -sh / 2 - ft - 0.05, 0.14, stripMat);
  }
  // 竖招（侧墙悬挂灯箱，双面可读）
  if (spec.blade !== false) {
    const vx = dh.x + (along === 'x' ? Math.sign(sw / 2 + 1.2) * (sw / 2 + 0.7) : 0);
    const vH = Math.min(2.4, Math.max(1.6, (cfg.h || 6) * 0.34)), vW = vH / 4;
    const vt = signTexture(spec, true);
    const vGrp = new THREE.Group();
    // 竖招挂在门一侧、垂直于墙面伸出
    const sideOff = along === 'x' ? (W / 2 - 0.6) * (spec.bladeSide === -1 ? -1 : 1) : (D / 2 - 0.6) * (spec.bladeSide === -1 ? -1 : 1);
    if (along === 'x') vGrp.position.set(dh.x + sideOff, H1 - 0.2 - vH / 2 + 0.6, dh.z + outZ * 0.55);
    else vGrp.position.set(dh.x + outX * 0.55, H1 - 0.2 - vH / 2 + 0.6, dh.z + sideOff);
    vGrp.rotation.y = yaw; g.add(vGrp);
    const vbox = new THREE.Mesh(new THREE.BoxGeometry(vW, vH, 0.16), fmat(0x14181f, { rough: 0.45, metal: 0.6 })); vbox.castShadow = true; vGrp.add(vbox);
    const vMat = style === 'plaque' ? new THREE.MeshStandardMaterial({ map: vt, roughness: 0.85 }) : new THREE.MeshBasicMaterial({ map: vt });
    for (const zf of [0.09, -0.09]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(vW - 0.04, vH - 0.04), vMat); p.position.z = zf; if (zf < 0) p.rotation.y = Math.PI; vGrp.add(p); }
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.5), fmat(0x1c2129)); arm.position.set(0, vH / 2 - 0.12, -0.28); vGrp.add(arm);
  }
  // 橱窗贴 / 门口海报（贴在门两侧墙面上，1.15m 高）
  if (spec.window) {
    const wT = ctex('wp:' + spec.name + spec.window.join('|'), 384, 512, (c, w, h) => {
      c.fillStyle = spec.bg || '#101820'; c.fillRect(0, 0, w, h);
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, hexA(spec.accent, 0.55)); gr.addColorStop(1, 'rgba(0,0,0,0.2)'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.strokeStyle = spec.accent; c.lineWidth = 10; c.strokeRect(10, 10, w - 20, h - 20);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `120px ${FONT}`; c.fillText(spec.icon || '🏪', w / 2, 116);
      c.fillStyle = '#ffffff'; c.font = `900 46px ${FONT}`; c.fillText(spec.name.slice(0, 6), w / 2, 212);
      c.fillStyle = spec.accent; c.fillRect(w / 2 - 90, 244, 180, 4);
      c.fillStyle = '#fff8e8'; c.font = `700 30px ${FONT}`;
      spec.window.slice(0, 4).forEach((ln, i) => c.fillText(ln, w / 2, 300 + i * 46));
      c.fillStyle = spec.accent; c.font = `800 24px ${FONT}`; c.fillText(spec.tag || '', w / 2, h - 34);
    });
    const wm = new THREE.MeshStandardMaterial({ map: wT, emissiveMap: wT, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.85 });
    const wW = 1.15, wH = 1.53;
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(wW, wH), wm);
      if (along === 'x') p.position.set(dh.x + s * (sw / 2 + 0.55 + wW / 2), 1.55, dh.z + outZ * 0.2);
      else p.position.set(dh.x + outX * 0.2, 1.55, dh.z + s * (sw / 2 + 0.55 + wW / 2));
      p.rotation.y = yaw; g.add(p);
      const back = new THREE.Mesh(new THREE.BoxGeometry(wW + 0.08, wH + 0.08, 0.05), fmat(0x14181f)); back.position.copy(p.position); back.rotation.y = yaw; back.translateZ(-0.03); g.add(back);
    }
  }
  // 门楣灯带（遮阳棚下方的霓虹条）
  const strip = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.9, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: accC }));
  strip.position.set(dh.x + outX * 0.46, sy - sh / 2 - 0.26, dh.z + outZ * 0.46); strip.rotation.y = yaw; g.add(strip);
  return { sw, sh, sy };
}

/* ═══════════════════ NPC 造型串：'civilian{idx}-u{HEX}' ═══════════════════ */
/* v4.2：NPC 职业分类（决定服装层 / 手持道具 / 姿态 / 帽饰） */
export const ROLE_CATS = ['chef', 'waiter', 'clerk', 'guard', 'medic', 'worker', 'fitness', 'student', 'shopper',
  'vendor', 'beggar', 'artist', 'craft', 'warden', 'photo'];   // v4.32：街头职业造型（streetfolk.js）
export function roleCat(role) {
  if (!role) return null;
  const r = String(role);
  // v4.32 街头职业（放在最前，避免「协管员」「摄影师」「外卖骑手摊主」等被后面的规则截走）
  if (/乞丐|流浪汉|要饭|拾荒老人/.test(r)) return 'beggar';
  if (/街头艺人|卖唱|卖艺|吉他手/.test(r)) return 'artist';
  if (/交通协管|协管员|劝导员/.test(r)) return 'warden';
  if (/摄影师|拍立得/.test(r)) return 'photo';
  if (/摊主|摊贩|小贩|卖报|报童|擦鞋|算命|半仙|画师|画家|速写|卖花|煎饼|烤串|奶茶|水果摊|旧书/.test(r)) return 'craft';
  if (/厨师|大师傅|面点|爆炒|厨房|料理|咖啡师|面包师|烘焙|甜品师/.test(r)) return 'chef';
  if (/服务员|打饭|传菜|迎宾|洗碗|保洁|清洁工|清洁员|杂工/.test(r)) return 'waiter';
  if (/保安|安保|警卫|民警|警察|协勤|协管|治安|军人|士兵|军官|战士|特勤|巡逻|门卫|执法/.test(r)) return 'guard';
  if (/医生|大夫|护士|医护|急救|兽医|药师|药房|实验|研究|科学|工程师|技术员|空管|讲解员|教师|老师|教授|讲师|图书管理员|化验/.test(r)) return 'medic';
  if (/工人|技工|维修|修车|电工|司机|快递|外卖|骑手|跑腿|地勤|渔民|船工|水手|矿工|采石|拾荒|园艺|护林|运维|巡检|监工|建筑|装修|搬运|装卸|管道|下水道|风电场|农场|木工|焊工|船长/.test(r)) return 'worker';
  if (/运动员|教练|救生|冲浪|球员|健身|体育/.test(r)) return 'fitness';
  if (/学生|青年|少年|小孩|儿童/.test(r)) return 'student';
  if (/收银|导购|销售|柜员|营业|理货|店员|前台|接待|大堂|文员|办公|职员|网管|银行|售票|票务|导医/.test(r)) return 'clerk';
  if (/顾客|游客|旅客|市民|居民|路人|行人|上班族|逛街|客人|访客|办事|取钱|理财|球迷|拍照|挑水果|试妆|看客|围观|老人|大爷|大妈|阿姨|情侣|摄影师|亲戚|朋友/.test(r)) return 'shopper';
  return null;
}

export function npcStyleFor(idx, uniformHex, roleOrCat) {
  const i = ((idx | 0) % 24 + 24) % 24;   // v4.20：NPC 造型 24 套
  let cat = null;
  if (roleOrCat) cat = ROLE_CATS.includes(roleOrCat) ? roleOrCat : roleCat(roleOrCat);
  let str = 'civilian' + i;
  if (uniformHex) str += '-u' + String(uniformHex).replace('#', '').toLowerCase().padStart(6, '0');
  if (cat) str += '-r' + cat;
  return str;
}

/* 常见身份 → 统一制服色（用于商场/南湾/环街等既有 NPC，按角色名自动区分） */
const ROLE_UNI = [
  [/摊主|摊贩|小贩|卖花|煎饼|烤串|奶茶|水果摊|旧书|纪念品/, '#b3402a'], [/乞丐|流浪汉|要饭/, '#4b4138'],
  [/街头艺人|卖唱|吉他手/, '#5a3f7a'], [/擦鞋|算命|半仙|画师|摄影师|卖报|报童/, '#6a4a2a'], [/协管|劝导员/, '#e8752a'],
  [/收银/, '#e07a26'], [/导购|销售|柜员|营业/, '#2b5f9e'], [/理货/, '#3f8f5a'], [/保安|安保|警卫/, '#23303f'],
  [/厨师|大师傅|师傅|面点|爆炒/, '#e8eef2'], [/服务员|打饭|阿姨/, '#d94a4a'], [/医生|大夫/, '#eef2f4'], [/护士/, '#7fc9c0'],
  [/药师|药房/, '#0f766e'], [/网管/, '#1f6fa8'], [/快递|外卖|骑手|跑腿/, '#e06a1a'], [/司机|车队/, '#3a4a5a'],
  [/邮/, '#187a4a'], [/修车|技工|维修|电工/, '#3b6ea5'], [/加油/, '#c9302e'], [/救生|冲浪教练/, '#0e8aa8'],
  [/渔民|船工/, '#3a6a8a'], [/游客|旅客|顾客|市民|居民|路人|逛街/, '#5a6470'], [/士兵|军人|战士/, '#4a5f3a'], [/军官/, '#3a4a2a'],
  [/工程师|研究员|技术/, '#5a6a8a'], [/学生|青年/, '#6b5b8a'], [/运动员|教练/, '#2a8a6a'], [/志愿者/, '#a855f7'],
];
export function roleUniform(role) {
  if (!role) return null;
  for (const [re, hex] of ROLE_UNI) if (re.test(role)) return hex;
  return null;
}

/* ═══════════════════ 32 家 services 店铺主题 ═══════════════════ */
// props(L)：L = { a:latHalf, dh:dHalf, cd:cDep, back(k), front(k), rot, h, rnd }，返回 [type, a, b, opts]
export const SHOP_SPEC = {
  svc_police: {
    sign: { icon: '🚔', style: 'lightbox', bg: '#0d2a55', accent: '#3b82f6', tag: 'POLICE STATION · 便民服务', est: '110 · 24H', window: ['报警求助 110', '户籍 · 证明 · 消案', '遵纪守法 平安宁波'] },
    interior: { floor: 'terrazzo', ceil: 'acoustic', lamp: 'tube', light: 0xe4f1ff },
    props: (L) => [
      ['equipLocker', -(L.a - 1.0), L.back(0.95), { w: 1.5, d: 0.55, h: 2.0 }], ['equipLocker', -(L.a - 2.75), L.back(0.95), { w: 1.5, d: 0.55, h: 2.0 }],
      ['monitorWall', 0, L.back(0.14), { w: 2.8, h: 1.5, y: 2.3, rot: L.backRot }],
      ['benchRow', -(L.a - 1.9), L.front(2.2), { n: 3, rot: L.rot + (L.ns ? 0 : 0) }],
      ['waterCooler', L.a - 1.0, L.front(1.4), {}],
      ['poster', L.a - 1.0, L.back(0.12), { y: 2.6, rot: L.backRot, key: 'pol', w: 1.2, h: 1.0, title: '警务公开栏', text: ['接警 110', '户籍办理', '失物招领', '治安调解'], bg: '#0f2a55', accent: '#3b82f6', emoji: '👮' }],
    ],
    roster: [['值班民警', '#1b3a6b', 'clerk'], ['协勤队员', '#2f4f7a', 'clerk2'], ['报案市民', null, 'g0'], ['户籍协管员', '#365a8a', 'g2'], ['办事群众', null, 'g3']],
  },
  svc_bank: {
    sign: { icon: '🏦', style: 'led', bg: '#2a2206', accent: '#f2c531', tag: 'CITY COMMERCIAL BANK · 24H', est: '金融 · 储蓄', window: ['个人储蓄', '理财专柜', 'ATM 24 小时', '存款保险'] },
    interior: { floor: 'marble', ceil: 'coffer', lamp: 'chandelier', light: 0xffe2b0 },
    props: (L) => [
      ['tellerGlass', -(L.a - 2.6), L.back(1.35), { w: 3.2, h: 1.5, color: 0x6a5426 }],
      ['tellerGlass', L.a - 2.6, L.back(1.35), { w: 3.2, h: 1.5, color: 0x6a5426 }],
      ['atm', -(L.a - 0.9), L.front(1.5), { tag: 'L', accent: '#f2c531' }], ['atm', -(L.a - 1.85), L.front(1.5), { tag: 'R', accent: '#f2c531' }],
      ['benchRow', L.a - 2.4, L.front(2.6), { n: 3, color: 0xb08a2a }],
      ['poster', 0, L.back(0.12), { y: 2.85, rot: L.backRot, key: 'bank', w: 2.6, h: 0.9, title: '今日牌价 · 存款利率', text: ['活期 0.35%   定期 2.15%', '理财年化 3.8% 起', '自助取现上限 $150'], bg: '#241d05', accent: '#f2c531', emoji: '💰' }],
      ['cashReg', 1.4, L.back(1.35), { y: 1.36, rot: L.rot }],
    ],
    roster: [['银行柜员', '#1a2a4a', 'clerk'], ['大堂经理', '#2a3a5a', 'clerk2'], ['取钱的市民', null, 'g0'], ['理财客户', '#3a4a6a', 'g2'], ['银行保安', '#1b2534', 'g3']],
  },
  svc_clinic0: {
    sign: { icon: '🏥', style: 'lightbox', bg: '#0c3a22', accent: '#22c55e', tag: 'COMMUNITY CLINIC · 免费急救', est: '24H 急诊', window: ['社区免费急救', '感冒 · 外伤处置', '慢病随访', '健康咨询'] },
    interior: { floor: 'linoleum', ceil: 'acoustic', lamp: 'panel', light: 0xf4fbff },
    props: (L) => [
      ['bed', -(L.a - 2.4), L.front(2.2), {}], ['bed', L.a - 2.4, L.front(2.2), {}],
      ['crossSign', 0, L.back(0.12), { y: 2.9, rot: L.backRot }],
      ['pharmShelf', -(L.a - 1.0), L.back(2.2), { w: 1.8, d: 0.45, h: 1.9 }],
      ['benchRow', L.a - 1.6, L.front(3.6), { n: 3, color: 0x3aa66a }],
      ['waterCooler', L.a - 1.0, L.front(1.3), {}],
      ['poster', L.a - 1.0, L.back(0.12), { y: 2.65, rot: L.backRot, key: 'cl0', w: 1.2, h: 1.0, title: '就诊须知', text: ['先到前台登记', '急诊优先', '免费急救', '保持安静'], bg: '#0c3a22', accent: '#22c55e', emoji: '🩺' }],
    ],
    roster: [['值班医生', '#eef2f4', 'clerk'], ['护士', '#7fc9c0', 'clerk2'], ['候诊病人', null, 'g0'], ['病人家属', null, 'g2'], ['取药居民', '#8a9aa0', 'g3']],
  },
  svc_pharmacy: {
    sign: { icon: '💊', style: 'neon', bg: '#082824', accent: '#14b8a6', tag: 'PHARMACY · 康宁药房', est: '处方 · OTC', window: ['处方药 · OTC', '医保定点', '免费量血压', '护理 +40HP'] },
    interior: { floor: 'tileIvory', ceil: 'panelBar', lamp: 'panel', light: 0xe8fff8 },
    props: (L) => [
      ['pharmShelf', -(L.a - 0.95), L.cd - 2.6, { w: 2.6, d: 0.5, h: 2.0 }], ['pharmShelf', -(L.a - 0.95), L.cd + 1.4, { w: 2.6, d: 0.5, h: 2.0 }],
      ['pharmShelf', L.a - 0.95, L.cd - 2.6, { w: 2.6, d: 0.5, h: 2.0 }], ['pharmShelf', L.a - 0.95, L.cd + 1.4, { w: 2.6, d: 0.5, h: 2.0 }],
      ['crossSign', 0, L.back(0.1), { y: 2.95, rot: L.backRot }],
      ['cashReg', 0.9, L.back(1.3), { y: 1.36, rot: L.rot }],
      ['poster', -(L.a - 1.8), L.back(0.12), { y: 2.7, rot: L.backRot, key: 'ph', w: 1.3, h: 0.95, title: '用药提示', text: ['按时服药', '忌酒忌辛辣', '老人儿童减量'], bg: '#082824', accent: '#14b8a6', emoji: '💊' }],
    ],
    roster: [['驻店药师', '#0f766e', 'clerk'], ['药房店员', '#14b8a6', 'clerk2'], ['买药的居民', null, 'g0'], ['老人', null, 'g2'], ['取药阿姨', null, 'g3']],
  },
  svc_lottery: {
    sign: { icon: '🎟', style: 'led', bg: '#280b0b', accent: '#ef4444', tag: 'LUCKY LOTTERY · $50 一注', est: '大奖等你', window: ['双色球 · 大乐透', '$50 一注', '刮刮乐即开即兑', '奖池 $8,860,000'], blade: true },
    interior: { floor: 'tileCheck', ceil: 'acoustic', lamp: 'tube', light: 0xfff1dc },
    props: (L) => [
      ['lotteryCounter', 0, L.back(1.35), { w: 3.0, d: 0.95 }],
      ['lotteryBoard', 0, L.back(0.14), { w: 3.0, h: 1.6, y: 2.35, rot: L.backRot }],
      ['poster', -(L.a - 1.2), L.cd, { y: 2.1, rot: L.rot + Math.PI, key: 'lot', w: 1.0, h: 1.4, title: '刮刮乐', text: ['即开即兑', '$10 / 张', '最高 $800'], bg: '#7a1414', accent: '#ffd34a', emoji: '🎫' }],
      ['benchRow', L.a - 1.4, L.front(2.4), { n: 2, color: 0xef4444 }],
    ],
    roster: [['彩票店主', '#b91c1c', 'clerk'], ['老彩民', null, 'g0'], ['彩民', null, 'g2'], ['刮刮乐阿姨', null, 'g3']],
  },
  svc_market0: {
    sign: { icon: '🛒', style: 'lightbox', bg: '#3a1e08', accent: '#f97316', tag: 'HUI MIN MARKET · 惠民超市', est: '平价 · 新鲜', window: ['每日新鲜蔬果', '三明治 · 咖啡', '会员日 9 折', '免费送袋'] },
    interior: { floor: 'tileIvory', ceil: 'panelBar', lamp: 'tube', light: 0xfff6e8 },
    props: (L) => [
      ['fridge', -(L.a - 0.95), L.cd - 2.4, { w: 1.3, d: 0.72, h: 2.05 }], ['fridge', -(L.a - 0.95), L.cd - 0.9, { w: 1.3, d: 0.72, h: 2.05 }],
      ['freezer', L.a - 1.6, L.cd + 1.6, { w: 1.7, d: 0.85 }],
      ['cashReg', 1.2, L.back(1.3), { y: 1.36, rot: L.rot }],
      ['poster', 0, L.back(0.12), { y: 2.9, rot: L.backRot, key: 'm0', w: 2.4, h: 0.8, title: '惠民特价', text: ['青菜 $3/斤  鸡蛋 $12/盒', '三明治 + 咖啡 = $18'], bg: '#3a1e08', accent: '#f97316', emoji: '🥬' }],
    ],
    roster: [['收银员', '#f97316', 'clerk'], ['理货员', '#fb923c', 'clerk2'], ['购物的居民', null, 'g0'], ['学生', null, 'g2'], ['推车阿姨', null, 'g3']],
  },
  svc_courier0: {
    sign: { icon: '📦', style: 'neon', bg: '#1e1233', accent: '#a855f7', tag: 'EXPRESS STATION · 极速快递', est: '寄件 · 取件', window: ['免费代收', '寄件 5 折', '取件码查询', '24H 自助柜'] },
    interior: { floor: 'slab', ceil: 'exposed', lamp: 'tube', light: 0xe8e0ff },
    props: (L) => [
      ['parcelRack', -(L.a - 0.9), L.cd - 2.2, { w: 2.4, d: 0.55, h: 2.0 }], ['parcelRack', -(L.a - 0.9), L.cd + 1.4, { w: 2.4, d: 0.55, h: 2.0 }],
      ['parcelRack', L.a - 0.9, L.cd - 2.2, { w: 2.4, d: 0.55, h: 2.0 }],
      ['parcelPile', L.a - 1.6, L.front(2.2), { n: 5 }],
      ['poster', 0, L.back(0.12), { y: 2.75, rot: L.backRot, key: 'cr', w: 2.2, h: 0.9, title: '取件须知', text: ['凭取件码取件', '超 3 天退回', '寄件请扫码下单'], bg: '#1e1233', accent: '#a855f7', emoji: '📮' }],
    ],
    roster: [['驿站站长', '#7c3aed', 'clerk'], ['快递小哥', '#a855f7', 'clerk2'], ['取件的居民', null, 'g0'], ['寄件的阿姨', null, 'g2'], ['分拣员', '#9333ea', 'g3']],
  },
  svc_hardware0: {
    sign: { icon: '🔧', style: 'plaque', bg: '#231a08', accent: '#eab308', tag: 'VETERAN HARDWARE · 老兵五金', est: '建材 · 工具', window: ['水暖电工', '五金工具', '建材辅料', '领取木板 ×2'], blade: true, bladeSide: -1 },
    interior: { floor: 'diamond', ceil: 'exposed', lamp: 'bulb', light: 0xffc98a },
    props: (L) => [
      ['hardwareShelf', -(L.a - 0.9), L.cd - 2.6, { w: 2.6, d: 0.55, h: 2.1 }], ['hardwareShelf', -(L.a - 0.9), L.cd + 1.5, { w: 2.6, d: 0.55, h: 2.1 }],
      ['hardwareShelf', L.a - 0.9, L.cd - 2.6, { w: 2.6, d: 0.55, h: 2.1 }],
      ['toolWall', L.a - 0.5, L.back(1.9), { w: 2.6, h: 1.5 }],
      ['workBench', L.a - 1.6, L.front(2.2), { w: 2.2, d: 0.85 }],
      ['oilBarrel', -(L.a - 1.8), L.front(2.0), { n: 3, seed: 1 }],
      ['poster', 0, L.back(0.12), { y: 2.8, rot: L.backRot, key: 'hw', w: 2.4, h: 0.8, title: '老兵五金 · 建材直供', text: ['木板 · 水泥 · 钢筋', '电钻 · 扳手 · 管件'], bg: '#231a08', accent: '#eab308', emoji: '🔨' }],
    ],
    roster: [['五金店主', '#a16207', 'clerk'], ['装修工人', null, 'g0'], ['包工头', null, 'g2'], ['水电工', null, 'g3'], ['学徒', '#ca8a04', 'g4']],
  },
  svc_food0: {
    sign: { icon: '🍜', style: 'red', bg: '#7a1414', accent: '#ffd34a', tag: 'GRANDMA NOODLES · 阿婆面馆', est: '老字号', badge: '热气腾腾', window: ['阳春面 $12', '红烧牛肉面 $22', '葱油拌面 $15', '加蛋 $2'], blade: true },
    interior: { floor: 'plankOak', ceil: 'tin', lamp: 'pendant', light: 0xffd2a0 },
    props: (L) => [
      ['stove', 0, L.back(0.95), { w: 2.2, d: 0.9 }],
      ['steamer', 1.9, L.back(0.8), {}],
      ['menuBoard', 0, L.back(0.12), { y: 2.75, rot: L.backRot, w: 3.0, h: 1.0, title: '阿婆面馆 · 菜单', text: ['阳春面 $12   葱油拌面 $15', '红烧牛肉面 $22   加蛋 $2'], bg: '#7a1414', accent: '#ffd34a', emoji: '🍜' }],
      ['diningTable', -(L.a - 2.4), L.cd - 1.0, { w: 1.1, color: 0x7a5232, stool: 0x9a3a2e }],
      ['diningTable', L.a - 2.4, L.cd - 1.0, { w: 1.1, color: 0x7a5232, stool: 0x9a3a2e }],
      ['diningTable', -(L.a - 2.4), L.front(2.1), { w: 1.1, color: 0x7a5232, stool: 0x9a3a2e }],
      ['diningTable', L.a - 2.4, L.front(2.1), { w: 1.1, color: 0x7a5232, stool: 0x9a3a2e }],
    ],
    roster: [['阿婆老板', '#b91c3c', 'clerk'], ['下面师傅', '#f43f5e', 'clerk2'], ['食客', null, 'g0'], ['吃饱的工人', null, 'g2'], ['外卖骑手', '#e06a1a', 'g3']],
  },
  svc_netcafe: {
    sign: { icon: '💻', style: 'neon', bg: '#07182b', accent: '#38bdf8', tag: 'STAR NET CAFE · 星辰网咖', est: 'RTX · 千兆', badge: '通宵营业', window: ['RTX 电竞区 $8/时', '饮料免费续杯', '通宵包夜 $30', '休息充电 +20HP'], blade: true },
    interior: { floor: 'hexTech', ceil: 'neonGrid', lamp: 'halo', light: 0x9fd8ff },
    props: (L) => [
      ['pcStation', -(L.a - 1.0), L.cd - 2.8, { w: 1.5 }], ['pcStation', -(L.a - 1.0), L.cd - 1.0, { w: 1.5 }], ['pcStation', -(L.a - 1.0), L.cd + 0.8, { w: 1.5 }],
      ['pcStation', L.a - 1.0, L.cd - 2.8, { w: 1.5 }], ['pcStation', L.a - 1.0, L.cd - 1.0, { w: 1.5 }], ['pcStation', L.a - 1.0, L.cd + 0.8, { w: 1.5 }],
      ['serverRack', 0, L.back(0.55), { w: 0.72, d: 0.86, h: 1.95 }],
      ['fridge', L.a - 1.1, L.front(1.5), { w: 1.2, d: 0.7, h: 1.95 }],
      ['neonSign', 0, L.back(0.1), { text: '星辰电竞 · GAMING', color: '#5fe6ff', w: 3.2, h: 0.5, y: 2.75, rot: L.backRot }],
      ['cashReg', 1.2, L.back(1.3), { y: 1.36, rot: L.rot }],
    ],
    roster: [['网管', '#0284c7', 'clerk'], ['打游戏的青年', null, 'g0'], ['开黑的学生', null, 'g2'], ['通宵老哥', null, 'g3'], ['外卖骑手', '#e06a1a', 'g4']],
  },
  svc_book: {
    sign: { icon: '📚', style: 'plaque', bg: '#161a33', accent: '#818cf8', tag: 'STARSEA BOOKSTORE · 星海科普书店', est: '图书 · 文创', window: ['科普读物', '技术文档', '新书推荐', '会员 8 折'] },
    interior: { floor: 'plankOak', ceil: 'plaster', lamp: 'pendant', light: 0xffe2b0 },
    props: (L) => [
      ['bookShelf', -(L.a - 0.65), L.cd - 2.6, { w: 2.6, h: 2.15, rot: 0 }], ['bookShelf', -(L.a - 0.65), L.cd + 1.2, { w: 2.6, h: 2.15, rot: 0 }],
      ['bookShelf', L.a - 0.65, L.cd - 2.6, { w: 2.6, h: 2.15 }], ['bookShelf', L.a - 0.65, L.cd + 1.2, { w: 2.6, h: 2.15 }],
      ['bookShelf', 0, L.back(1.9), { w: 3.0, h: 2.15 }],
      ['diningTable', L.a - 2.6, L.front(2.3), { w: 1.1, color: 0x5a4028, stool: 0x3a2f4a }],
      ['poster', 0, L.back(0.12), { y: 2.8, rot: L.backRot, key: 'bk', w: 2.4, h: 0.8, title: '新书推荐', text: ['《火箭推进原理》', '《深空导航手册》'], bg: '#161a33', accent: '#818cf8', emoji: '🚀' }],
      ['cashReg', 1.2, L.back(1.3), { y: 1.36, rot: L.rot }],
    ],
    roster: [['书店店员', '#4f46e5', 'clerk'], ['看书的工程师', null, 'g0'], ['天文爱好者', null, 'g2'], ['写作业的学生', null, 'g3'], ['老教授', null, 'g4']],
  },
  svc_post0: {
    sign: { icon: '📮', style: 'plaque', bg: '#0d2a16', accent: '#22c55e', tag: 'STAR CITY POST · 星城邮局', est: '邮政 · 快递', window: ['信件 · 包裹', 'EMS 特快', '集邮文创', '领取补给'] },
    interior: { floor: 'terrazzo', ceil: 'acoustic', lamp: 'panel', light: 0xf1fff6 },
    props: (L) => [
      ['mailPost', -(L.a - 1.7), L.front(2.0), {}],
      ['parcelRack', L.a - 0.9, L.cd - 2.2, { w: 2.4, h: 2.0 }], ['parcelRack', L.a - 0.9, L.cd + 1.4, { w: 2.4, h: 2.0 }],
      ['counter', 0, L.back(1.3), { w: L.cw, d: 1.0, h: 1.05, color: 0x1c5a36, top: 0xd9dde4 }],
      ['poster', 0, L.back(0.12), { y: 2.75, rot: L.backRot, key: 'po', w: 2.2, h: 0.9, title: '邮政资费表', text: ['平信 $1   挂号 $5', 'EMS 特快 $18 起'], bg: '#0d2a16', accent: '#22c55e', emoji: '📮' }],
      ['cashReg', 1.1, L.back(1.3), { y: 1.36, rot: L.rot }],
    ],
    roster: [['邮递员', '#15803d', 'clerk'], ['邮政营业员', '#22c55e', 'clerk2'], ['寄信的老伯', null, 'g0'], ['取包裹的居民', null, 'g2']],
  },
  svc_market1: {
    sign: { icon: '🎖', style: 'red', bg: '#5a1a12', accent: '#ffd34a', tag: 'PX STORE · 军民服务社', est: '军供 · 平价', badge: '军属优先', window: ['军供粮油', '日常百货', '军属平价', '免费补给'] },
    interior: { floor: 'tileIvory', ceil: 'panelBar', lamp: 'tube', light: 0xfff6e8 },
    props: (L) => [
      ['fridge', -(L.a - 0.95), L.cd - 2.0, { w: 1.3, d: 0.72, h: 2.05 }],
      ['freezer', L.a - 1.6, L.cd + 1.6, { w: 1.7, d: 0.85 }],
      ['cashReg', 1.2, L.back(1.3), { y: 1.36, rot: L.rot }],
      ['banner', 0, L.back(0.12), { y: 2.9, rot: L.backRot, key: 'px', w: 3.0, h: 0.7, text: '军民服务社 · 为兵服务', text2: ['军需百货 · 平价供应'], bg: '#5a1a12', accent: '#ffd34a' }],
    ],
    roster: [['军需售货员', '#b45309', 'clerk'], ['军属', null, 'g0'], ['基地士兵', '#4a5f3a', 'g2'], ['年轻军官', '#3a4a2a', 'g3']],
  },
  svc_food1: {
    sign: { icon: '🍲', style: 'red', bg: '#5a2a0a', accent: '#ffd34a', tag: 'CITY CANTEEN · 市民大食堂', est: '一日三餐', badge: '大锅热菜', window: ['大锅菜 $12', '米饭管饱', '红烧肉 $18', '军属窗口'], blade: true, bladeSide: -1 },
    interior: { floor: 'tileIvory', ceil: 'exposed', lamp: 'tube', light: 0xfff1dc },
    props: (L) => [
      ['stove', -(L.a - 1.0), L.back(0.95), { w: 2.2, d: 0.9 }], ['steamer', L.a - 1.0, L.back(0.8), {}],
      ['menuBoard', 0, L.back(0.12), { y: 2.75, rot: L.backRot, w: 3.2, h: 1.0, title: '市民大食堂 · 今日供应', text: ['红烧肉 $18   西红柿炒蛋 $10', '大锅菜 $12   米饭管饱'], bg: '#5a2a0a', accent: '#ffd34a', emoji: '🍚' }],
      ['diningTable', -(L.a - 2.5), L.cd - 1.6, { w: 1.1, color: 0x6a5032, stool: 0x4a5f3a }], ['diningTable', L.a - 2.5, L.cd - 1.6, { w: 1.1, color: 0x6a5032, stool: 0x4a5f3a }],
      ['diningTable', -(L.a - 2.5), L.front(2.0), { w: 1.1, color: 0x6a5032, stool: 0x4a5f3a }], ['diningTable', L.a - 2.5, L.front(2.0), { w: 1.1, color: 0x6a5032, stool: 0x4a5f3a }],
    ],
    roster: [['食堂大师傅', '#c2410c', 'clerk'], ['打饭阿姨', '#f97316', 'clerk2'], ['士兵', '#4a5f3a', 'g0'], ['基地工程师', null, 'g2'], ['军属', null, 'g3']],
  },
  svc_post1: {
    sign: { icon: '✉️', style: 'lightbox', bg: '#0e3a1e', accent: '#22c55e', tag: 'UNION POST · 联合邮局', est: '军邮 · 快递', window: ['军邮专线', '文件寄递', '包裹代收', '领取补给'] },
    interior: { floor: 'linoleum', ceil: 'panelBar', lamp: 'panel', light: 0xf1fff6 },
    props: (L) => [
      ['parcelRack', -(L.a - 0.9), L.cd - 1.8, { w: 2.4, h: 2.0 }], ['parcelRack', -(L.a - 0.9), L.cd + 1.6, { w: 2.4, h: 2.0 }],
      ['mailPost', L.a - 1.6, L.front(2.0), {}],
      ['counter', 0, L.back(1.3), { w: L.cw, d: 1.0, h: 1.05, color: 0x1f5a32, top: 0xcfd8d0 }],
      ['poster', 0, L.back(0.12), { y: 2.75, rot: L.backRot, key: 'po1', w: 2.2, h: 0.9, title: '军邮专线', text: ['文件寄递 · 48H 达', '包裹代收点'], bg: '#0e3a1e', accent: '#22c55e', emoji: '✉️' }],
    ],
    roster: [['军邮员', '#15803d', 'clerk'], ['基地通信兵', '#4a5f3a', 'clerk2'], ['寄信的士兵', null, 'g0'], ['取包裹的军属', null, 'g2']],
  },
  svc_garage1: {
    sign: { icon: '⚡', style: 'led', bg: '#231d08', accent: '#eab308', tag: 'QUICK AUTO REPAIR · 快修汽修站', est: '抢修 24H', window: ['电力抢修', '电机水泵维修', '车辆救援', '电瓶更换'] },
    interior: { floor: 'diamond', ceil: 'exposed', lamp: 'bulb', light: 0xffc98a },
    props: (L) => [
      ['carLift', -(L.a - 1.6), L.cd, { w: 2.8, h: 2.6 }],
      ['workBench', L.a - 1.4, L.cd - 2.4, { w: 2.2, d: 0.85 }],
      ['toolWall', L.a - 0.5, L.cd + 0.4, { w: 2.6, h: 1.5 }],
      ['tireStack', L.a - 1.6, L.front(1.8), { r: 0.42, n: 4 }],
      ['oilBarrel', -(L.a - 1.4), L.front(1.6), { n: 3, seed: 2 }],
      ['poster', 0, L.back(0.12), { y: 2.8, rot: L.backRot, key: 'g1', w: 2.4, h: 0.8, title: '电力抢修 · 24H 待命', text: ['故障报修 · 车辆救援', '安全第一 预防为主'], bg: '#231d08', accent: '#eab308', emoji: '⚡' }],
    ],
    roster: [['抢修班长', '#a16207', 'clerk'], ['电力电工', '#3b6ea5', 'clerk2'], ['等修车的司机', null, 'g0'], ['货车司机', null, 'g2']],
  },
  svc_market2: {
    sign: { icon: '🪖', style: 'led', bg: '#231a06', accent: '#f59e0b', tag: 'SERVICE STORE · 优品生活超市', est: '军人优待', window: ['军需用品', '日用百货', '免费补给', '军人优先'] },
    interior: { floor: 'tileCheck', ceil: 'acoustic', lamp: 'tube', light: 0xfff6e8 },
    props: (L) => [
      ['fridge', L.a - 0.95, L.cd - 1.8, { w: 1.3, d: 0.72, h: 2.05 }],
      ['freezer', -(L.a - 1.6), L.cd + 1.4, { w: 1.7, d: 0.85 }],
      ['cashReg', 1.2, L.back(1.3), { y: 1.36, rot: L.rot }],
      ['banner', 0, L.back(0.12), { y: 2.85, rot: L.backRot, key: 's2', w: 2.8, h: 0.7, text: '军人服务社 · 拥军惠民', text2: ['军需百货 · 平价供应'], bg: '#231a06', accent: '#f59e0b' }],
    ],
    roster: [['服务社售货员', '#b45309', 'clerk'], ['老兵', null, 'g0'], ['基地士兵', '#4a5f3a', 'g2'], ['军属', null, 'g3']],
  },
  svc_clinic1: {
    sign: { icon: '⛑', style: 'lightbox', bg: '#12301a', accent: '#22c55e', tag: 'RENHE FIRST AID · 仁和急救站', est: '急救 24H', window: ['24H 急救', '外伤包扎', '免费清创', '吸氧输液'] },
    interior: { floor: 'slab', ceil: 'exposed', lamp: 'tube', light: 0xf4fbff },
    props: (L) => [
      ['bed', -(L.a - 2.4), L.front(2.2), {}], ['bed', L.a - 2.4, L.front(2.2), {}],
      ['pharmShelf', -(L.a - 1.0), L.back(2.2), { w: 1.8, h: 1.9 }],
      ['crossSign', 0, L.back(0.1), { y: 2.9, rot: L.backRot }],
      ['benchRow', L.a - 1.4, L.cd, { n: 2, color: 0x3aa66a }],
      ['poster', 0, L.back(0.12), { y: 2.55, rot: L.backRot, key: 'cl1', w: 2.2, h: 0.8, title: '仁和急救站', text: ['外伤止血 · 骨折固定', '清创包扎 · 免费急救'], bg: '#12301a', accent: '#22c55e', emoji: '⛑' }],
    ],
    roster: [['急诊医生', '#eef2f4', 'clerk'], ['急救员', '#7fc9c0', 'clerk2'], ['伤者', null, 'g0'], ['居民', null, 'g2']],
  },
  svc_garage0: {
    sign: { icon: '🛠', style: 'plaque', bg: '#221c10', accent: '#eab308', tag: 'LAO LI GARAGE · 老李修车铺', est: '修车 · 改装', window: ['补胎换胎', '焊接改装', '废铁回收', '车辆检修'] },
    interior: { floor: 'concreteStain', ceil: 'exposed', lamp: 'bulb', light: 0xffc98a },
    props: (L) => [
      ['carLift', L.a - 1.7, L.cd, { w: 2.8, h: 2.6 }],
      ['workBench', -(L.a - 1.6), L.cd - 2.0, { w: 2.2, d: 0.85 }],
      ['tireStack', -(L.a - 1.6), L.cd + 1.2, { r: 0.42, n: 4 }], ['tireStack', -(L.a - 1.6), L.front(2.0), { r: 0.36, n: 3 }],
      ['oilBarrel', L.a - 1.4, L.front(1.6), { n: 3, seed: 3 }],
      ['poster', 0, L.back(0.12), { y: 2.75, rot: L.backRot, key: 'g0', w: 2.2, h: 0.8, title: '老李修车铺', text: ['补胎 · 焊接 · 改装', '现金交易 概不赊账'], bg: '#221c10', accent: '#eab308', emoji: '🛠' }],
    ],
    roster: [['修车老板', '#a16207', 'clerk'], ['学徒', '#ca8a04', 'clerk2'], ['货车司机', null, 'g0'], ['路人', null, 'g2']],
  },
  svc_courier1: {
    sign: { icon: '📦', style: 'plaque', bg: '#1c2418', accent: '#a855f7', tag: 'SHUNDA DEPOT · 顺达补给站', est: '收购 · 补给', window: ['废料回收', '补给换取', '邮包代收', '以物易物'] },
    interior: { floor: 'slab', ceil: 'exposed', lamp: 'bulb', light: 0xffc98a },
    props: (L) => [
      ['parcelRack', -(L.a - 0.9), L.cd - 1.6, { w: 2.4, h: 2.0 }],
      ['parcelPile', L.a - 1.6, L.cd + 0.8, { n: 5 }], ['parcelPile', -(L.a - 1.8), L.front(2.0), { n: 4 }],
      ['oilBarrel', L.a - 1.4, L.back(1.6), { n: 2, seed: 0 }],
      ['poster', 0, L.back(0.12), { y: 2.75, rot: L.backRot, key: 'c1', w: 2.2, h: 0.8, title: '顺达补给站', text: ['废料换补给', '罐头 / 绷带 / 能量饮料'], bg: '#1c2418', accent: '#a855f7', emoji: '📦' }],
    ],
    roster: [['补给站站长', '#7c3aed', 'clerk'], ['拾荒者', null, 'g0'], ['旧货商', null, 'g2'], ['跑腿小哥', '#e06a1a', 'g3']],
  },
  svc_hardware1: {
    sign: { icon: '🔩', style: 'plaque', bg: '#221c10', accent: '#eab308', tag: 'XINDA HARDWARE · 鑫达五金铺', est: '旧件 · 建材', window: ['废钢旧件', '五金建材', '现场切割', '领取木板 ×2'] },
    interior: { floor: 'concreteStain', ceil: 'exposed', lamp: 'bulb', light: 0xffc98a },
    props: (L) => [
      ['hardwareShelf', -(L.a - 0.9), L.cd - 1.6, { w: 2.4, h: 2.1 }], ['hardwareShelf', L.a - 0.9, L.cd - 1.6, { w: 2.6, h: 2.1 }],
      ['toolWall', 0, L.back(1.9), { w: 2.6, h: 1.5 }],
      ['workBench', L.a - 1.6, L.front(2.2), { w: 2.2, d: 0.85 }],
      ['oilBarrel', -(L.a - 1.6), L.front(1.9), { n: 3, seed: 1 }],
      ['poster', 0, L.back(0.12), { y: 2.75, rot: L.backRot, key: 'h1', w: 2.2, h: 0.8, title: '鑫达五金铺', text: ['废钢旧件 · 五金建材', '现场切割 · 价格面议'], bg: '#221c10', accent: '#eab308', emoji: '🔩' }],
    ],
    roster: [['五金铺老板', '#a16207', 'clerk'], ['拾荒者', null, 'g0'], ['焊工', null, 'g2'], ['路人', null, 'g3']],
  },
  svc_food2: {
    sign: { icon: '🦐', style: 'red', bg: '#0a2a33', accent: '#3ee6ff', tag: 'SEAFOOD STALL · 海港海鲜大排档', est: '现捞现做', badge: '生猛海鲜', window: ['清蒸石斑 $68', '椒盐皮皮虾 $48', '蒜蓉扇贝 $8/只', '海鲜粥 $28'], blade: true },
    interior: { floor: 'plankOak', ceil: 'tin', lamp: 'pendant', light: 0xffd2a0 },
    props: (L) => [
      ['fishTub', -(L.a - 2.2), L.cd - 1.4, { w: 2.0, d: 0.9 }], ['fishTub', L.a - 2.2, L.cd - 1.4, { w: 2.0, d: 0.9 }],
      ['fishTub', -(L.a - 2.2), L.front(2.0), { w: 2.0, d: 0.9 }],
      ['crabCrate', L.a - 1.8, L.front(2.0), {}],
      ['stove', 0, L.back(0.95), { w: 2.2, d: 0.9 }],
      ['menuBoard', 0, L.back(0.12), { y: 2.75, rot: L.backRot, w: 3.2, h: 1.0, title: '海港海鲜大排档 · 时价', text: ['清蒸石斑 $68   椒盐皮皮虾 $48', '蒜蓉扇贝 $8/只   海鲜粥 $28'], bg: '#0a2a33', accent: '#3ee6ff', emoji: '🦐' }],
      ['diningTable', -(L.a - 4.6), L.cd - 1.2, { w: 1.1, color: 0x6a5032, stool: 0x1f6a7a }],
      ['diningTable', -(L.a - 4.6), L.front(2.0), { w: 1.1, color: 0x6a5032, stool: 0x1f6a7a }],
    ],
    roster: [['海鲜老板', '#0e7490', 'clerk'], ['爆炒师傅', '#e8eef2', 'clerk2'], ['食客', null, 'g0'], ['渔民', '#3a6a8a', 'g2'], ['游客', null, 'g3']],
  },
  svc_hardware2: {
    sign: { icon: '🎣', style: 'plaque', bg: '#152024', accent: '#eab308', tag: 'FISHING & TOOLS · 海钓渔具五金', est: '渔具 · 五金', window: ['鱼竿鱼线', '网具浮标', '船用五金', '领取木板 ×2'] },
    interior: { floor: 'plankWorn', ceil: 'exposed', lamp: 'bulb', light: 0xffc98a },
    props: (L) => [
      ['surfRack', -(L.a - 1.8), L.cd, { w: 2.6, h: 2.3 }],
      ['hardwareShelf', L.a - 0.9, L.cd - 1.8, { w: 2.4, h: 2.1 }],
      ['toolWall', L.a - 0.5, L.back(1.9), { w: 2.4, h: 1.4 }],
      ['crabCrate', -(L.a - 1.6), L.front(1.9), {}],
      ['workBench', L.a - 1.6, L.front(2.2), { w: 2.0, d: 0.8 }],
      ['poster', 0, L.back(0.12), { y: 2.75, rot: L.backRot, key: 'h2', w: 2.2, h: 0.8, title: '海钓渔具五金', text: ['鱼竿 · 鱼线 · 网具浮标', '船用五金 · 现场修网'], bg: '#152024', accent: '#eab308', emoji: '🎣' }],
    ],
    roster: [['渔具店老板', '#a16207', 'clerk'], ['渔民', '#3a6a8a', 'clerk2'], ['海钓客', null, 'g0'], ['修网工', null, 'g2']],
  },
  svc_market3: {
    sign: { icon: '🏪', style: 'lightbox', bg: '#3a2a08', accent: '#f97316', tag: 'BAY CONVENIENCE · 邻里便利店', est: '24H · 海边', window: ['24H 营业', '冰镇饮料', '沙滩用品', '免费补给'] },
    interior: { floor: 'tileCheck', ceil: 'panelBar', lamp: 'panel', light: 0xfff6e8 },
    props: (L) => [
      ['fridge', -(L.a - 0.95), L.cd - 1.4, { w: 1.3, d: 0.72, h: 2.05 }], ['fridge', -(L.a - 0.95), L.cd + 0.2, { w: 1.3, d: 0.72, h: 2.05 }],
      ['freezer', L.a - 1.6, L.cd - 1.0, { w: 1.7, d: 0.85 }],
      ['cashReg', 1.2, L.back(1.3), { y: 1.36, rot: L.rot }],
      ['poster', 0, L.back(0.12), { y: 2.8, rot: L.backRot, key: 'm3', w: 2.4, h: 0.8, title: '邻里便利店', text: ['冰镇饮料 · 防晒霜 · 拖鞋', '24 小时营业 全年无休'], bg: '#3a2a08', accent: '#f97316', emoji: '🏖' }],
    ],
    roster: [['夜班店员', '#ea580c', 'clerk'], ['游客', null, 'g0'], ['冲浪客', '#0e8aa8', 'g2'], ['社区居民', null, 'g3']],
  },
  svc_market4: {
    sign: { icon: '🏄', style: 'neon', bg: '#06243a', accent: '#0ea5e9', tag: 'SURF SHOP · 极限运动装备店', est: '冲浪 · 潜水', badge: '浪起来', window: ['冲浪板租售', '潜水装备', '防晒泳衣', '教练预约'], blade: true },
    interior: { floor: 'linoleum', ceil: 'exposed', lamp: 'tube', light: 0xdff4ff },
    props: (L) => [
      ['surfRack', -(L.a - 1.8), L.cd - 0.6, { w: 2.8, h: 2.3 }], ['surfRack', L.a - 1.8, L.cd - 0.6, { w: 2.8, h: 2.3 }],
      ['wetsuitRack', 0, L.back(1.9), { w: 2.2, h: 2.0 }],
      ['displayCase', -(L.a - 1.6), L.front(2.0), { w: 1.8, d: 0.6, h: 1.0, color: 0x0b3a52 }],
      ['mannequin', L.a - 1.3, L.front(2.0), { color: 0x0ea5e9, pants: 0x1e3a5a }],
      ['counter', 0, L.back(1.3), { w: L.cw, d: 1.0, h: 1.05, color: 0x2a5a7a, top: 0xdfe9ee }],
      ['cashReg', 1.0, L.back(1.3), { y: 1.36, rot: L.rot }],
    ],
    roster: [['冲浪教练', '#0e8aa8', 'clerk'], ['装备店员', '#0ea5e9', 'clerk2'], ['潜水员', null, 'g0'], ['游客', null, 'g2'], ['冲浪客', null, 'g3']],
  },
  svc_clinic2: {
    sign: { icon: '🏥', style: 'lightbox', bg: '#0b3324', accent: '#22c55e', tag: 'BAY CLINIC · 康乐社区诊所', est: '24H 急救', window: ['社区急救', '中暑 · 晒伤', '外伤缝合', '免费包扎'] },
    interior: { floor: 'linoleum', ceil: 'acoustic', lamp: 'panel', light: 0xf4fbff },
    props: (L) => [
      ['bed', -(L.a - 2.4), L.front(2.2), {}], ['bed', L.a - 2.4, L.front(2.2), {}],
      ['pharmShelf', -(L.a - 1.0), L.back(2.2), { w: 1.8, h: 1.9 }],
      ['crossSign', 0, L.back(0.1), { y: 2.9, rot: L.backRot }],
      ['benchRow', L.a - 1.6, L.front(3.6), { n: 3, color: 0x3aa66a }],
      ['poster', 0, L.back(0.12), { y: 2.55, rot: L.backRot, key: 'cl2', w: 2.2, h: 0.8, title: '康乐社区诊所', text: ['中暑 · 晒伤 · 外伤处置', '免费急救 · 全天接诊'], bg: '#0b3324', accent: '#22c55e', emoji: '🏥' }],
    ],
    roster: [['全科医生', '#eef2f4', 'clerk'], ['社区护士', '#7fc9c0', 'clerk2'], ['晒太阳的居民', null, 'g0'], ['社区居民', null, 'g2']],
  },
  svc_garage2: {
    sign: { icon: '🚜', style: 'plaque', bg: '#221c10', accent: '#eab308', tag: 'FARM REPAIR · 兴农农机维修站', est: '农机 · 车辆', window: ['拖拉机维修', '收割机保养', '电焊补胎', '农机配件'] },
    interior: { floor: 'concreteStain', ceil: 'exposed', lamp: 'bulb', light: 0xffc98a },
    props: (L) => [
      ['carLift', -(L.a - 1.7), L.cd, { w: 2.8, h: 2.6 }],
      ['workBench', L.a - 1.4, L.cd - 2.4, { w: 2.2, d: 0.85 }],
      ['tireStack', L.a - 1.6, L.cd + 0.6, { r: 0.48, n: 4 }],
      ['oilBarrel', L.a - 1.4, L.front(1.8), { n: 3, seed: 2 }],
      ['poster', 0, L.back(0.12), { y: 2.75, rot: L.backRot, key: 'g2', w: 2.2, h: 0.8, title: '兴农农机维修站', text: ['拖拉机 · 收割机 · 水泵', '电焊补胎 · 配件齐全'], bg: '#221c10', accent: '#eab308', emoji: '🚜' }],
    ],
    roster: [['农机维修师', '#a16207', 'clerk'], ['学徒', '#ca8a04', 'clerk2'], ['农户', null, 'g0'], ['送货司机', null, 'g2']],
  },
  svc_courier2: {
    sign: { icon: '🌿', style: 'neon', bg: '#0b2a18', accent: '#22c55e', tag: 'ECO STATION · 绿洲市民驿站', est: '补给 · 休憩', window: ['生态补给', '观鸟地图', '免费饮水', '领取绷带'] },
    interior: { floor: 'plankOak', ceil: 'plaster', lamp: 'tube', light: 0xe8fff0 },
    props: (L) => [
      ['parcelRack', -(L.a - 0.9), L.cd - 1.2, { w: 2.4, h: 2.0 }],
      ['benchRow', 0, L.front(2.2), { n: 3, color: 0x3a8a5a }],
      ['waterCooler', L.a - 1.0, L.front(1.4), {}],
      ['poster', -(L.a - 1.0), L.back(0.12), { y: 2.65, rot: L.backRot, key: 'c2', w: 1.4, h: 1.0, title: '湿地保护', text: ['禁止垂钓', '垃圾带走', '保护候鸟'], bg: '#0b2a18', accent: '#22c55e', emoji: '🌿' }],
      ['plant', L.a - 1.2, L.back(1.8), {}],
    ],
    roster: [['生态驿站管理员', '#15803d', 'clerk'], ['护林员', '#2f6a4a', 'clerk2'], ['游客', null, 'g0'], ['摄影师', null, 'g2']],
  },
  svc_food3: {
    sign: { icon: '🍱', style: 'red', bg: '#2a1a0a', accent: '#f97316', tag: 'DOCK CANTEEN · 蓝领食堂', est: '工人窗口', badge: '实惠管饱', window: ['两荤一素 $15', '米饭管饱', '夜宵窗口', '港区饭票'], blade: true, bladeSide: -1 },
    interior: { floor: 'tileIvory', ceil: 'exposed', lamp: 'tube', light: 0xfff1dc },
    props: (L) => [
      ['stove', -(L.a - 1.0), L.back(0.95), { w: 2.2, d: 0.9 }], ['steamer', L.a - 1.0, L.back(0.8), {}],
      ['menuBoard', 0, L.back(0.12), { y: 2.75, rot: L.backRot, w: 3.2, h: 1.0, title: '蓝领食堂 · 今日菜单', text: ['两荤一素 $15   米饭管饱', '红烧带鱼 · 土豆炖肉 · 炒时蔬'], bg: '#2a1a0a', accent: '#f97316', emoji: '🍱' }],
      ['diningTable', -(L.a - 2.5), L.cd - 1.6, { w: 1.1, color: 0x6a5032, stool: 0x3a5a7a }], ['diningTable', L.a - 2.5, L.cd - 1.6, { w: 1.1, color: 0x6a5032, stool: 0x3a5a7a }],
      ['diningTable', -(L.a - 2.5), L.front(2.0), { w: 1.1, color: 0x6a5032, stool: 0x3a5a7a }], ['diningTable', L.a - 2.5, L.front(2.0), { w: 1.1, color: 0x6a5032, stool: 0x3a5a7a }],
    ],
    roster: [['食堂大师傅', '#c2410c', 'clerk'], ['打菜阿姨', '#f97316', 'clerk2'], ['港口工人', null, 'g0'], ['吊车司机', null, 'g2'], ['货车司机', null, 'g3']],
  },
  svc_fuel0: {
    sign: { icon: '⛽', style: 'led', bg: '#260c0c', accent: '#ef4444', tag: 'GAS STATION · 环城加油站', est: '24H 加油', window: ['92# / 95# 汽油', '柴油 · 机油', '免费打气', '便利店补给'], blade: true },
    interior: { floor: 'diamond', ceil: 'exposed', lamp: 'tube', light: 0xfff1dc },
    props: (L) => [
      ['gasPump', -(L.a - 1.4), L.cd - 2.4, { color: 0xc9302e }], ['gasPump', -(L.a - 1.4), L.cd - 0.6, { color: 0xc9302e }],
      ['oilBarrel', L.a - 1.4, L.cd - 2.2, { n: 3, seed: 0 }],
      ['fridge', L.a - 0.95, L.cd + 0.8, { w: 1.2, d: 0.7, h: 1.95 }],
      ['workBench', -(L.a - 1.6), L.front(2.2), { w: 2.0, d: 0.8 }],
      ['poster', 0, L.back(0.12), { y: 2.75, rot: L.backRot, key: 'fu', w: 2.4, h: 0.8, title: '环城加油站', text: ['92# 95# 汽油 · 柴油 · 机油', '24 小时营业 · 免费打气'], bg: '#260c0c', accent: '#ef4444', emoji: '⛽' }],
      ['cashReg', 1.1, L.back(1.3), { y: 1.36, rot: L.rot }],
    ],
    roster: [['加油员', '#dc2626', 'clerk'], ['便利店收银员', '#ea580c', 'clerk2'], ['过路司机', null, 'g0'], ['货车司机', null, 'g2'], ['出租车司机', null, 'g3']],
  },
  svc_courier3: {
    sign: { icon: '🏃', style: 'neon', bg: '#1e1233', accent: '#a855f7', tag: 'CITY SERVICE · 市民服务驿站', est: '便民 · 休憩', window: ['市民补给', '赛事信息', '免费饮水', '领取绷带'] },
    interior: { floor: 'tileIvory', ceil: 'panelBar', lamp: 'panel', light: 0xf4f0ff },
    props: (L) => [
      ['benchRow', -(L.a - 2.0), L.front(2.4), { n: 3, color: 0x8a56c8 }],
      ['waterCooler', L.a - 1.0, L.front(1.4), {}],
      ['parcelRack', L.a - 0.9, L.cd, { w: 2.4, h: 2.0 }],
      ['poster', 0, L.back(0.12), { y: 2.75, rot: L.backRot, key: 'c3', w: 2.6, h: 0.8, title: '市民服务驿站', text: ['赛事信息 · 便民服务', '免费饮水 · 应急药品'], bg: '#1e1233', accent: '#a855f7', emoji: '🏃' }],
    ],
    roster: [['驿站志愿者', '#a855f7', 'clerk'], ['运动员', '#2a8a6a', 'clerk2'], ['市民', null, 'g0'], ['快递员', '#e06a1a', 'g2']],
  },
  svc_hardware3: {
    sign: { icon: '🔨', style: 'plaque', bg: '#231a08', accent: '#eab308', tag: 'BUILDING SUPPLY · 宏发五金建材店', est: '建材 · 工具', window: ['水泥钢筋', '板材瓷砖', '电动工具', '领取木板 ×2'] },
    interior: { floor: 'concreteStain', ceil: 'exposed', lamp: 'tube', light: 0xfff1dc },
    props: (L) => [
      ['hardwareShelf', -(L.a - 0.9), L.cd - 1.8, { w: 2.6, h: 2.1 }], ['hardwareShelf', L.a - 0.9, L.cd - 1.8, { w: 2.6, h: 2.1 }],
      ['toolWall', 0, L.back(1.9), { w: 2.6, h: 1.5 }],
      ['workBench', -(L.a - 1.6), L.front(2.2), { w: 2.2, d: 0.85 }],
      ['parcelPile', L.a - 1.8, L.front(2.0), { n: 5 }],
      ['oilBarrel', L.a - 1.4, L.back(1.7), { n: 2, seed: 1 }],
      ['poster', 0, L.back(0.12), { y: 2.75, rot: L.backRot, key: 'h3', w: 2.4, h: 0.8, title: '宏发五金建材店', text: ['水泥 · 钢筋 · 板材 · 瓷砖', '电动工具 · 送货上门'], bg: '#231a08', accent: '#eab308', emoji: '🔨' }],
    ],
    roster: [['建材店老板', '#a16207', 'clerk'], ['装修工', null, 'g0'], ['瓦工', null, 'g2'], ['包工头', null, 'g3'], ['送货司机', null, 'g4']],
  },
};

/* ═══════════════════ 既有店铺（环街 / 南湾 / 商场 / 加油站 / 山脊）招牌主题 ═══════════════════ */
export const LEGACY_SHOP = {
  '24H 便利店': { icon: '🏪', style: 'lightbox', bg: '#0d2a1a', accent: '#7dffb0', tag: '24H CONVENIENCE · 便利店', est: '24H 营业', window: ['24 小时营业', '热食 · 冷饮', '日用品', '免费热水'] },
  '一乐拉面': { icon: '🍜', style: 'red', bg: '#7a1414', accent: '#ffd34a', tag: 'ICHIRO RAMEN · 一乐拉面', est: '秘制豚骨', badge: '营业中', blade: true, window: ['豚骨拉面 $20', '叉烧拉面 $28', '溏心蛋 $3', '味噌汤 $8'] },
  '阿强汽修': { icon: '🛠', style: 'plaque', bg: '#1c1f24', accent: '#ffb648', tag: 'A QIANG AUTO · 修车 / 改装', est: '修车 · 改装', window: ['修车保养', '钣金喷漆', '轮胎电瓶', '道路救援'] },
  '铁馆健身': { icon: '🏋', style: 'led', bg: '#1a0d0d', accent: '#ff4a4a', tag: 'IRON GYM · 铁馆健身', est: '24H 开放', window: ['器械区', '私教课程', '月卡 $99', '免费体验'] },
  '冲浪用品店': { icon: '🏄', style: 'neon', bg: '#06243a', accent: '#3ee6ff', tag: 'SURF SHOP · 冲浪 / 潜水', est: '冲浪 · 潜水', blade: true, window: ['冲浪板租售', '潜水装备', '防晒泳衣', '教练预约'] },
  '海鲜餐厅': { icon: '🦞', style: 'red', bg: '#0a2630', accent: '#ffb648', tag: 'SEAFOOD · 南湾渔港', est: '现捞现做', badge: '生猛海鲜', blade: true, window: ['清蒸石斑 $88', '蒜蓉龙虾 $128', '椒盐皮皮虾 $58', '海鲜粥 $28'] },
  '邻里便利店': { icon: '🏪', style: 'lightbox', bg: '#3a2a08', accent: '#ffd27a', tag: '24H · 邻里便利店', est: '24H 营业', window: ['24 小时营业', '冰镇饮料', '沙滩用品', '免费补给'] },
  '南湾海洋馆': { icon: '🐬', style: 'neon', bg: '#062030', accent: '#4fd6ff', tag: 'OCEANARIUM · 南湾海洋馆', est: '海豚表演', window: ['海豚剧场', '海底隧道', '企鹅馆', '亲子票 $40'] },
  '港区加油站': { icon: '⛽', style: 'led', bg: '#260c0c', accent: '#d23a2e', tag: 'PORT GAS · 港区加油站', est: '24H 加油', window: ['92# / 95# 汽油', '柴油 · 机油', '便利店', '免费打水'] },
  '山脊购物中心': { icon: '🛍', style: 'lightbox', bg: '#2a0d24', accent: '#ff3d81', tag: 'RIDGE MALL · 1F 超市', est: '百货 · 超市', window: ['1F 超市', '生鲜专区', '日用百货', '会员日 9 折'] },
  '星耀广场 · 环球购物中心': { icon: '🛍', style: 'neon', bg: '#1a0d26', accent: '#ff5ad5', tag: 'STARLIGHT MALL · 环球购物中心', est: '1F 百货 / 超市', window: ['1F 百货 / 专柜', '超市 · 生鲜', '屋顶花园', '美食广场'] },
};
