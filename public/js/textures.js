// 程序化 PBR 贴图：全部在浏览器里用 Canvas 生成（反照率 + 法线 + 粗糙度），无需下载任何素材
import * as THREE from 'three';

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// 可平铺的 value noise
function makeNoise(w, h, scale, rnd) {
  const gw = Math.max(2, Math.round(w / scale)), gh = Math.max(2, Math.round(h / scale));
  const g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const fx = x / w * gw, fy = y / h * gh;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = g[(y0 % gh) * gw + (x0 % gw)], b = g[(y0 % gh) * gw + ((x0 + 1) % gw)];
      const c = g[((y0 + 1) % gh) * gw + (x0 % gw)], d = g[((y0 + 1) % gh) * gw + ((x0 + 1) % gw)];
      out[y * w + x] = (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
    }
  }
  return out;
}

function fbm(w, h, baseScale, octaves, seed) {
  const rnd = mulberry32(seed);
  const out = new Float32Array(w * h);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = makeNoise(w, h, Math.max(2, baseScale / (1 << o)), rnd);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

// 把 Float32 高度场写进 canvas（灰度）
function fieldToCanvas(field, w, h) {
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(255, field[i] * 255));
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function pixelCanvas(w, h, fn) {
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const rgb = fn(x, y);
      d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// 高度图 → 切线空间法线贴图
function heightToNormal(heightCanvas, strength) {
  const w = heightCanvas.width, h = heightCanvas.height;
  const src = heightCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h), octx = out.getContext('2d');
  const img = octx.createImageData(w, h), d = img.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      let nx = -dx, ny = dy, nz = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * w + x) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function toTex(canvas, { srgb = true, repeat = 1 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function pack(albedoCanvas, heightCanvas, roughCanvas, normalStrength, repeat, normalFromHeight = true) {
  const normalCanvas = normalFromHeight ? heightToNormal(heightCanvas, normalStrength) : heightCanvas;
  return {
    map: toTex(albedoCanvas, { srgb: true, repeat }),
    normalMap: toTex(normalCanvas, { srgb: false, repeat }),
    roughnessMap: toTex(roughCanvas, { srgb: false, repeat }),
  };
}

/* ------------------------------- 各类材质 ------------------------------- */

function makeSand() {
  const S = 512;
  const n1 = fbm(S, S, 128, 4, 11), n2 = fbm(S, S, 32, 3, 23), n3 = fbm(S, S, 8, 2, 37);
  // 风纹
  const albedo = pixelCanvas(S, S, (x, y) => {
    const ripple = 0.5 + 0.5 * Math.sin((x * 0.09 + n1[y * S + x] * 7 + y * 0.02));
    const grain = n3[y * S + x];
    let k = 0.78 + 0.16 * n1[y * S + x] + 0.10 * ripple + 0.10 * (grain - 0.5);
    const r = 205 * k, g = 172 * k, b = 118 * k;
    return [Math.min(255, r), Math.min(255, g), Math.min(255, b)];
  });
  const height = pixelCanvas(S, S, (x, y) => {
    const ripple = 0.5 + 0.5 * Math.sin((x * 0.09 + n1[y * S + x] * 7 + y * 0.02));
    const v = 0.35 + 0.3 * ripple + 0.35 * n3[y * S + x];
    const g = Math.max(0, Math.min(255, v * 255)); return [g, g, g];
  });
  // 小石子
  const ctx = albedo.getContext('2d');
  const rnd = mulberry32(5);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * S, y = rnd() * S, r = 0.8 + rnd() * 2.2;
    ctx.fillStyle = `rgba(${90 + rnd() * 60 | 0},${80 + rnd() * 50 | 0},${60 + rnd() * 40 | 0},0.55)`;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.7, rnd() * 3, 0, 6.3); ctx.fill();
  }
  const rough = pixelCanvas(S, S, (x, y) => {
    const g = 220 + 30 * (n2[y * S + x] - 0.5) | 0; return [g, g, g];
  });
  return pack(albedo, height, rough, 1.6, 1);
}

function makeBrick() {
  const S = 512;
  const rows = 8, cols = 4;
  const bh = S / rows, bw = S / cols;
  const albedo = makeCanvas(S, S), ctx = albedo.getContext('2d');
  const height = makeCanvas(S, S), hctx = height.getContext('2d');
  const rough = makeCanvas(S, S), rctx = rough.getContext('2d');
  ctx.fillStyle = '#b7a58a'; ctx.fillRect(0, 0, S, S);          // 灰浆
  hctx.fillStyle = '#3a3a3a'; hctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#f0f0f0'; rctx.fillRect(0, 0, S, S);
  const rnd = mulberry32(77);
  const noise = fbm(S, S, 16, 3, 99);
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw * 0.5;
    for (let c = -1; c < cols + 1; c++) {
      const x = c * bw + off + 3, y = r * bh + 3, w = bw - 6, h = bh - 6;
      const tone = 0.82 + rnd() * 0.3;
      const base = [190 * tone, 150 * tone, 112 * tone];
      ctx.fillStyle = `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`;
      ctx.fillRect(x, y, w, h);
      // 砖面斑驳
      ctx.fillStyle = 'rgba(90,60,40,0.10)';
      for (let k = 0; k < 14; k++) ctx.fillRect(x + rnd() * w, y + rnd() * h, 3 + rnd() * 10, 2 + rnd() * 5);
      // 高光上沿 / 阴影下沿
      ctx.fillStyle = 'rgba(255,235,200,0.16)'; ctx.fillRect(x, y, w, 3);
      ctx.fillStyle = 'rgba(40,25,15,0.25)'; ctx.fillRect(x, y + h - 4, w, 4);
      // 高度
      const hv = 175 + rnd() * 45 | 0;
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, y, w, h);
      hctx.strokeStyle = '#5a5a5a'; hctx.lineWidth = 3; hctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      // 粗糙度
      const rv = 195 + rnd() * 40 | 0;
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`; rctx.fillRect(x, y, w, h);
    }
  }
  // 用噪声叠加细节
  const actx = albedo.getContext('2d');
  const id = actx.getImageData(0, 0, S, S), dd = id.data;
  for (let i = 0; i < S * S; i++) {
    const k = 0.86 + 0.28 * noise[i];
    dd[i * 4] = Math.min(255, dd[i * 4] * k); dd[i * 4 + 1] = Math.min(255, dd[i * 4 + 1] * k); dd[i * 4 + 2] = Math.min(255, dd[i * 4 + 2] * k);
  }
  actx.putImageData(id, 0, 0);
  return pack(albedo, height, rough, 2.4, 1);
}

function makeConcrete() {
  const S = 512;
  const n1 = fbm(S, S, 96, 4, 301), n2 = fbm(S, S, 12, 3, 302);
  const albedo = pixelCanvas(S, S, (x, y) => {
    const k = 0.84 + 0.20 * n1[y * S + x] + 0.08 * (n2[y * S + x] - 0.5);
    // 竖向水渍
    const stain = Math.max(0, Math.sin(x * 0.045 + n1[(y * S + x) % (S * S)] * 9)) * 0.08;
    return [208 * k - stain * 120, 194 * k - stain * 110, 168 * k - stain * 90];
  });
  const ctx = albedo.getContext('2d');
  // 裂缝
  ctx.strokeStyle = 'rgba(70,60,45,0.5)'; ctx.lineWidth = 1.5;
  const rnd = mulberry32(9);
  for (let c = 0; c < 5; c++) {
    let x = rnd() * S, y = rnd() * S; ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (rnd() - 0.5) * 60; y += rnd() * 40; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  const height = pixelCanvas(S, S, (x, y) => { const v = 0.5 + 0.5 * (n2[y * S + x] - 0.5) + 0.2 * (n1[y * S + x] - 0.5); const g = Math.max(0, Math.min(255, v * 255)); return [g, g, g]; });
  const rough = pixelCanvas(S, S, (x, y) => { const g = 225 + 25 * (n2[y * S + x] - 0.5) | 0; return [g, g, g]; });
  return pack(albedo, height, rough, 1.1, 1);
}

function makeWood() {
  const S = 512;
  const planks = 4, pw = S / planks;
  const albedo = makeCanvas(S, S), ctx = albedo.getContext('2d');
  const height = makeCanvas(S, S), hctx = height.getContext('2d');
  const rough = makeCanvas(S, S), rctx = rough.getContext('2d');
  const rnd = mulberry32(513);
  for (let p = 0; p < planks; p++) {
    const x = p * pw;
    const tone = 0.8 + rnd() * 0.35;
    ctx.fillStyle = `rgb(${150 * tone | 0},${104 * tone | 0},${58 * tone | 0})`; ctx.fillRect(x, 0, pw, S);
    hctx.fillStyle = '#c8c8c8'; hctx.fillRect(x + 3, 0, pw - 6, S);
    hctx.fillStyle = '#303030'; hctx.fillRect(x, 0, 3, S); hctx.fillRect(x + pw - 3, 0, 3, S);
    rctx.fillStyle = '#c0c0c0'; rctx.fillRect(x, 0, pw, S);
    // 木纹
    for (let k = 0; k < 38; k++) {
      const gx = x + 4 + rnd() * (pw - 8);
      ctx.strokeStyle = `rgba(${60 + rnd() * 50 | 0},${38 + rnd() * 30 | 0},${18 + rnd() * 16 | 0},${0.12 + rnd() * 0.2})`;
      ctx.lineWidth = 0.8 + rnd() * 2.2;
      ctx.beginPath(); ctx.moveTo(gx, 0);
      for (let y = 0; y <= S; y += 32) ctx.lineTo(gx + Math.sin(y * 0.02 + p + k) * 4 + (rnd() - 0.5) * 3, y);
      ctx.stroke();
      // 高度纹理
      hctx.strokeStyle = `rgba(140,140,140,${0.25 + rnd() * 0.3})`; hctx.lineWidth = 1 + rnd() * 1.5;
      hctx.beginPath(); hctx.moveTo(gx, 0); hctx.lineTo(gx + (rnd() - 0.5) * 8, S); hctx.stroke();
    }
    // 节疤
    for (let k = 0; k < 2; k++) {
      const cx = x + pw * 0.3 + rnd() * pw * 0.4, cy = rnd() * S;
      ctx.strokeStyle = 'rgba(50,30,14,0.5)'; ctx.lineWidth = 1.2;
      for (let r = 2; r < 9; r += 2.5) { ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 1.7, 0, 0, 6.3); ctx.stroke(); }
    }
    // 钉子
    ctx.fillStyle = 'rgba(40,40,45,0.8)';
    for (const ny of [18, S - 18]) { ctx.beginPath(); ctx.arc(x + pw * 0.5, ny, 2.6, 0, 6.3); ctx.fill(); }
  }
  return pack(albedo, height, rough, 2.2, 1);
}

function makeMetal() {
  const S = 256;
  const n1 = fbm(S, S, 64, 3, 71), n2 = fbm(S, S, 8, 2, 72);
  const albedo = pixelCanvas(S, S, (x, y) => {
    const streak = Math.sin(y * 0.9 + n1[y * S + x] * 12) * 0.04;
    const k = 0.56 + 0.10 * n1[y * S + x] + streak + 0.06 * (n2[y * S + x] - 0.5);
    const v = Math.max(0, Math.min(255, k * 255));
    return [v * 0.92, v * 0.96, v * 1.05];
  });
  const height = pixelCanvas(S, S, (x, y) => { const v = 128 + 60 * (n1[y * S + x] - 0.5); return [v, v, v]; });
  const rough = pixelCanvas(S, S, (x, y) => { const g = 105 + 50 * (n2[y * S + x] - 0.5) | 0; return [g, g, g]; });
  return pack(albedo, height, rough, 1.2, 1);
}

function makeContainer() {
  const S = 512;
  // 波纹板：竖条纹（正弦），周期 32px
  const albedo = makeCanvas(S, S), ctx = albedo.getContext('2d');
  const height = makeCanvas(S, S), hctx = height.getContext('2d');
  const rough = makeCanvas(S, S), rctx = rough.getContext('2d');
  const n = fbm(S, S, 32, 3, 811), n2 = fbm(S, S, 8, 2, 812);
  const id = ctx.createImageData(S, S), dd = id.data;
  const hid = hctx.createImageData(S, S), hd = hid.data;
  const rid = rctx.createImageData(S, S), rd = rid.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const c = Math.sin(x / 32 * Math.PI * 2);
      const k = 0.86 + 0.14 * c + 0.10 * (n[y * S + x] - 0.5) + 0.05 * (n2[y * S + x] - 0.5);
      const rust = Math.max(0, (y / S - 0.72) * 3) * (0.4 + n2[y * S + x]);
      dd[i] = Math.min(255, 225 * k); dd[i + 1] = Math.min(255, 228 * k); dd[i + 2] = Math.min(255, 232 * k); dd[i + 3] = 255;
      if (rust > 0.05) { dd[i] = dd[i] * (1 - rust * 0.4) + 115 * rust * 0.4; dd[i + 1] = dd[i + 1] * (1 - rust * 0.41) + 62 * rust * 0.41; dd[i + 2] = dd[i + 2] * (1 - rust * 0.5) + 30 * rust * 0.5; }
      const hv = 128 + c * 100; hd[i] = hd[i + 1] = hd[i + 2] = hv; hd[i + 3] = 255;
      const rv = 150 + 50 * n2[y * S + x]; rd[i] = rd[i + 1] = rd[i + 2] = rv; rd[i + 3] = 255;
    }
  }
  ctx.putImageData(id, 0, 0); hctx.putImageData(hid, 0, 0); rctx.putImageData(rid, 0, 0);
  // 横向加强筋
  for (const y of [24, S - 30]) { ctx.fillStyle = 'rgba(60,65,72,0.55)'; ctx.fillRect(0, y, S, 8); hctx.fillStyle = '#f0f0f0'; hctx.fillRect(0, y, S, 8); }
  return pack(albedo, height, rough, 3.2, 1);
}

function makeTiles() {
  const S = 512, N = 4, ts = S / N;
  const albedo = makeCanvas(S, S), ctx = albedo.getContext('2d');
  const height = makeCanvas(S, S), hctx = height.getContext('2d');
  const rough = makeCanvas(S, S), rctx = rough.getContext('2d');
  ctx.fillStyle = '#8b8172'; ctx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#303030'; hctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#f2f2f2'; rctx.fillRect(0, 0, S, S);
  const rnd = mulberry32(431);
  const n = fbm(S, S, 24, 3, 432);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = c * ts + 4, y = r * ts + 4, w = ts - 8, h = ts - 8;
    const t = 0.8 + rnd() * 0.32;
    ctx.fillStyle = `rgb(${176 * t | 0},${160 * t | 0},${136 * t | 0})`; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,245,225,0.12)'; ctx.fillRect(x, y, w, 3);
    ctx.fillStyle = 'rgba(50,40,30,0.22)'; ctx.fillRect(x, y + h - 4, w, 4);
    const hv = 190 + rnd() * 40 | 0; hctx.fillStyle = `rgb(${hv},${hv},${hv})`; hctx.fillRect(x, y, w, h);
    const rv = 150 + rnd() * 60 | 0; rctx.fillStyle = `rgb(${rv},${rv},${rv})`; rctx.fillRect(x, y, w, h);
  }
  const id = ctx.getImageData(0, 0, S, S), dd = id.data;
  for (let i = 0; i < S * S; i++) { const k = 0.88 + 0.24 * n[i]; dd[i * 4] = Math.min(255, dd[i * 4] * k); dd[i * 4 + 1] = Math.min(255, dd[i * 4 + 1] * k); dd[i * 4 + 2] = Math.min(255, dd[i * 4 + 2] * k); }
  ctx.putImageData(id, 0, 0);
  return pack(albedo, height, rough, 2.6, 1);
}

export function buildTextures() {
  const t0 = performance.now();
  const T = {
    sand: makeSand(),
    brick: makeBrick(),
    concrete: makeConcrete(),
    wood: makeWood(),
    metal: makeMetal(),
    container: makeContainer(),
    tiles: makeTiles(),
  };
  T.buildMs = Math.round(performance.now() - t0);
  return T;
}