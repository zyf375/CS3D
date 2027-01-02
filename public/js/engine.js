// 渲染引擎：WebGL2 + HDR 后期（GTAO 环境光遮蔽 / Bloom 泛光 / ACES 色调映射 / SMAA 抗锯齿）+ 物理天空与 IBL 环境光
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { probeGPU } from './gpu.js';   // v4.28：GPU 渲染探测（硬加速探针 / 显卡分级）

export const QUALITY_PRESETS = {
  // v4.22：CPU 极速档 —— 内部低分辨率 · 关阴影/后期/泛光/AA · 浓雾遮远景 · Lambert 材质（cpufast.js）
  // v4.36：渲染加速 2.0 —— CPU 档 dpr 0.5 → 0.4（550×310 → 440×248，像素 -36%）、far 230 → 200、fog 0.0046 → 0.0052
  // v4.28：GPU 渲染档（low/medium/high/ultra）—— shadowEvery = 阴影贴图刷新间隔（2 = 隔帧更新，阴影 pass 开销减半）
  cpu:    { label: 'CPU 极速（软件渲染 · 5~10+ FPS）', gpu: false, dpr: 0.4, shadows: false, post: false, ao: false, bloom: 0,    smaa: false, shadowSize: 512,  shadowEvery: 0, far: 200,  fog: 0.0052, tone: false },
  low:    { label: 'GPU · 低（流畅）',     gpu: true,  dpr: 1.0, shadows: false, post: false, ao: false, bloom: 0,    smaa: false, shadowSize: 1024, shadowEvery: 0, far: 520,  fog: 0.0019, tone: true },
  medium: { label: 'GPU · 中（均衡）',     gpu: true,  dpr: 1.0, shadows: true,  post: true,  ao: false, bloom: 0.16, smaa: true,  shadowSize: 1024, shadowEvery: 2, far: 800,  fog: 0.0017, tone: true },
  high:   { label: 'GPU · 高（推荐）',     gpu: true,  dpr: 1.5, shadows: true,  post: true,  ao: true,  bloom: 0.20, smaa: true,  shadowSize: 2048, shadowEvery: 2, far: 1500, fog: 0.0017, tone: true },
  ultra:  { label: 'GPU · 极致（发烧）',   gpu: true,  dpr: 2.0, shadows: true,  post: true,  ao: true,  bloom: 0.26, smaa: true,  shadowSize: 4096, shadowEvery: 1, far: 1500, fog: 0.0017, tone: true },
};

/* v4.22 / v4.28：探测显卡 / 是否软件渲染（SwiftShader · llvmpipe · Microsoft Basic Render…）—— 实际探测在 gpu.js 的 probeGPU() */
export function detectGPU() {
  const p = probeGPU();
  return { name: p.name, vendor: p.vendor, soft: p.soft || p.tier === 'soft', hw: p.hw, webgl2: p.webgl2, webgpu: p.webgpu, tier: p.tier };
}

export class Engine {
  constructor(canvas, qualityKey = 'high') {
    this.canvas = canvas;
    // v4.22：软件渲染（无独显 / 远程桌面 / 虚拟机）默认直接进 CPU 极速档；用户手动选过画质则以用户为准
    // v4.28：修掉旧版读错 key（localStorage 'quality' → 主程序实际存在 'cs3d_quality'）导致「用户选过 GPU 档仍被强制改回 CPU」的问题
    const probe = detectGPU();
    const gpu = probeGPU();
    this.gpu = gpu; this.gpuName = gpu.name || probe.name; this.isSoftwareGL = gpu.tier === 'soft';
    let saved = null; try { const raw = localStorage.getItem('cs3d_quality'); saved = raw === null ? null : JSON.parse(raw); } catch (e) {}
    if ((probe.soft || gpu.tier === 'soft') && !saved) qualityKey = 'cpu';
    this.qualityKey = QUALITY_PRESETS[qualityKey] ? qualityKey : 'high';
    this._forceShadow = true; this._shadowEvery = 1; this._rf = 0;
    this.width = window.innerWidth;
    this.height = window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      canvas, antialias: !this.isSoftwareGL, powerPreference: 'high-performance', stencil: false, alpha: false,
      desynchronized: true,   // v4.28：GPU 直通画布（减少合成延迟）
    });
    renderer.debug.checkShaderErrors = false;   // v4.28：关掉着色器错误字符串构建，首帧 / 切换画质时的编译更快
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;      // v4.28：阴影贴图改为「按画质节流刷新」（见 render()），不再每帧重算
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xc9b48e, 0.0017);   // v2.1：指数雾；v2.7 世界扩到 960m，雾密度 0.0021 → 0.0017（仍能看清 300~420m，远处自然淡出）
    this._fogDensity = 0.0017;

    this.camera = new THREE.PerspectiveCamera(75, this.width / this.height, 0.03, 1500);   // v4.49：近裁剪 0.06 → 0.03（贴墙时不再近裁穿墙）  // v2.1：远裁剪拉到 1500m（远景天际线）
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);   // 第一人称武器模型挂在相机下面

    /* ---------- 天空 + 太阳 ---------- */
    const elevation = 34, azimuth = 155;
    const phi = THREE.MathUtils.degToRad(90 - elevation);
    const theta = THREE.MathUtils.degToRad(azimuth);
    this.sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);

    const sky = new Sky();
    sky.scale.setScalar(4500);
    const u = sky.material.uniforms;
    u.turbidity.value = 2.4;
    u.rayleigh.value = 2.2;
    u.mieCoefficient.value = 0.003;
    u.mieDirectionalG.value = 0.82;
    u.sunPosition.value.copy(this.sunDir);
    // 压低天空 HDR 亮度，避免 ACES 色调映射后天空过曝成纯白（保留蓝天渐变）
    sky.material.fragmentShader = sky.material.fragmentShader.replace(
      'gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * 0.40, 1.0 );');
    sky.material.needsUpdate = true;
    this.scene.add(sky);
    this.sky = sky;

    // 从天空烘焙环境贴图（IBL），让 PBR 材质有真实的天光反射
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromScene(this.scene, 0.02, 0.1, 10000);
    this.scene.environment = envRT.texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    /* ---------- 光照 ---------- */
    const sun = new THREE.DirectionalLight(0xfff0d8, 3.0);
    sun.position.copy(this.sunDir).multiplyScalar(85);
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    sun.shadow.camera.left = -48;
    sun.shadow.camera.right = 48;
    sun.shadow.camera.top = 48;
    sun.shadow.camera.bottom = -48;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 220;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 2.2;
    this._shadowFocus = { x: 0, z: 0 };
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;

    const hemi = new THREE.HemisphereLight(0xa8c8ff, 0x8a7452, 0.32);
    this.scene.add(hemi);
    this.hemi = hemi;

    /* ---------- 后期 ---------- */
    this.composer = null;
    this.post = {};
    // v4.58：渲染覆盖层 —— 全能参数台 / PerfGovernor 在不改画质档位的前提下单独覆盖阴影 / 后期 / 雾 / 视距（null = 跟随画质档）
    this.ov = { shadows: null, shadowSize: 0, shadowEvery: 0, post: null, ao: null, aoIntensity: 0, bloom: null, bloomStrength: -1, smaa: null, fog: 0, far: 0, exposure: -1 };
    this._eff = null;
    this._buildComposer();
    this._applyQuality();

    window.addEventListener('resize', () => this.resize());
  }

  _buildComposer() {
    if (this.composer) { try { this.composer.dispose(); } catch (e) {} }
    const w = this.width, h = this.height;
    const composer = new EffectComposer(this.renderer);
    composer.setPixelRatio(this.renderer.getPixelRatio());
    composer.setSize(w, h);
    this.post.render = new RenderPass(this.scene, this.camera);
    composer.addPass(this.post.render);

    this.post.gtao = new GTAOPass(this.scene, this.camera, w, h);
    this.post.gtao.output = GTAOPass.OUTPUT.Default;
    this.post.gtao.blendIntensity = 0.9;
    this.post.gtao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.1, thickness: 1.4, scale: 1.0, samples: 16, distanceFallOff: 0.9 });
    this.post.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 16 });
    composer.addPass(this.post.gtao);

    this.post.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.2, 0.5, 0.88);
    composer.addPass(this.post.bloom);

    this.post.output = new OutputPass();
    composer.addPass(this.post.output);

    this.post.smaa = new SMAAPass(w, h);
    composer.addPass(this.post.smaa);

    this.composer = composer;
  }

  _applyQuality() {
    const q = QUALITY_PRESETS[this.qualityKey];
    const ov = this.ov || {};
    const dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;

    // v4.22：画质档位 → 远裁剪 / 雾密度 / 色调映射（CPU 档关 ACES，省掉逐片元色调映射）；v4.58：覆盖层优先
    const far = ov.far > 0 ? ov.far : (q.far || 1500);
    const fog = (ov.fog > 0 ? ov.fog : (q.fog || 0.0017)) * (this.envFogMul || 1);   // v4.69：地图环境倍率（夜晚 / 沙尘 / 雾岛）
    this.camera.far = far;
    this.camera.updateProjectionMatrix();
    if (this.scene.fog) { this.scene.fog.density = fog; this._fogDensity = fog; }
    this.renderer.toneMapping = q.tone === false ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = (ov.exposure > 0 ? ov.exposure : 0.95) * (this.envExpMul || 1);   // v4.69：地图环境曝光倍率
    this.isCpuTier = this.qualityKey === 'cpu';

    // 阴影：ov.shadows = null 跟随预设；true / false 强制开 / 关（CPU 档也可强制打开，用软阴影 1024 以上）
    const shadows = ov.shadows == null ? !!q.shadows : !!ov.shadows;
    const size = ov.shadowSize > 0 ? ov.shadowSize : (q.shadowSize || 1024);
    this.renderer.shadowMap.enabled = shadows;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    this.sun.castShadow = shadows;
    this.renderer.shadowMap.autoUpdate = false;   // v4.28：手动控制阴影更新（切档时强制刷一次）
    this.renderer.shadowMap.needsUpdate = true;
    this._forceShadow = true; this._shadowEvery = Math.max(1, ov.shadowEvery > 0 ? ov.shadowEvery : (q.shadowEvery || 1)); this._rf = 0;

    // 后期链：post 总闸 + 单项覆盖（AO / Bloom / SMAA），关掉任何一项就跳过对应 pass
    const postOn = ov.post == null ? !!q.post : !!ov.post;
    const ao = postOn && (ov.ao == null ? !!q.ao : !!ov.ao);
    const bloomOn = postOn && (ov.bloom == null ? q.bloom > 0 : !!ov.bloom);
    const bloomStrength = ov.bloomStrength >= 0 ? ov.bloomStrength : (q.bloom || 0.2);
    const smaa = postOn && (ov.smaa == null ? !!q.smaa : !!ov.smaa);
    const aoIntensity = ov.aoIntensity > 0 ? ov.aoIntensity : 0.9;
    this._eff = { shadows, shadowSize: size, shadowEvery: this._shadowEvery, post: postOn, ao, aoIntensity, bloom: bloomOn, bloomStrength, smaa, far, fog };
    if (!this.composer) return;
    this.post.gtao.enabled = ao;
    if (this.post.gtao) this.post.gtao.blendIntensity = aoIntensity;
    this.post.bloom.enabled = bloomOn;
    this.post.bloom.strength = bloomStrength;
    this.post.smaa.enabled = smaa;
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this.width, this.height);
    this.usePost = postOn;
  }

  // v4.58：覆盖层接口（PerfGovernor / 全能参数台用）—— 传 {} 里的 null / 0 / -1 表示跟随画质档
  setOverrides(o = {}) {
    Object.assign(this.ov, o);
    this._applyQuality();
  }
  clearOverrides() {
    this.ov = { shadows: null, shadowSize: 0, shadowEvery: 0, post: null, ao: null, aoIntensity: 0, bloom: null, bloomStrength: -1, smaa: null, fog: 0, far: 0, exposure: -1 };
    this._applyQuality();
  }

  /* v2.1：阴影相机跟随玩家（阴影范围 ±48m 始终罩住玩家附近，否则离开原点后没有影子） */
  setShadowFocus(x, z) {
    const f = this._shadowFocus;
    if (Math.abs(x - f.x) < 2.5 && Math.abs(z - f.z) < 2.5) return;
    if (Math.abs(x - f.x) > 14 || Math.abs(z - f.z) > 14) this._forceShadow = true;   // v4.28：瞬移 / 重生 → 阴影下一帧立刻重算
    f.x = x; f.z = z;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + this.sunDir.x * 85, this.sunDir.y * 85, z + this.sunDir.z * 85);
    this.sun.target.updateMatrixWorld();
  }

  setQuality(key) {
    if (!QUALITY_PRESETS[key]) return;
    this.qualityKey = key;
    this._applyQuality();
  }

  // v4.28：当前渲染模式文本（F10 面板 / 测试用）
  renderInfo() {
    const q = QUALITY_PRESETS[this.qualityKey] || {}, e = this._eff || {};
    return {
      key: this.qualityKey, label: q.label || this.qualityKey, gpuMode: q.gpu === true,
      shadows: e.shadows === true, shadowEvery: this._shadowEvery || 1, post: this.usePost === true,
      ao: e.ao === true, bloom: e.bloom === true, smaa: e.smaa === true,
      dpr: Math.round(this.renderer.getPixelRatio() * 100) / 100, far: this.camera.far, fog: this.scene.fog ? this.scene.fog.density : 0,
      gpuName: (this.gpu && this.gpu.name) || this.gpuName || '', tier: (this.gpu && this.gpu.tier) || 'soft',
    };
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setSize(this.width, this.height);
      if (this.post.gtao) this.post.gtao.setSize(this.width, this.height);
      if (this.post.smaa) this.post.smaa.setSize(this.width, this.height);
      if (this.post.bloom) this.post.bloom.setSize(this.width, this.height);
    }
  }

  render() {
    const rn = this.renderer;
    const shadowsOn = this._eff ? this._eff.shadows : !!(QUALITY_PRESETS[this.qualityKey] || {}).shadows;
    if (shadowsOn) {
      // v4.28：阴影贴图节流 —— 高 / 中档每 2 帧才重算一次阴影（阴影 pass 通常是 GPU 上最贵的一遍），
      //         切档 / 瞬移后由 _forceShadow 立即刷新；极致档每帧刷新
      this._rf = (this._rf | 0) + 1;
      rn.shadowMap.needsUpdate = this._forceShadow || this._shadowEvery <= 1 || (this._rf % this._shadowEvery === 1);
      this._forceShadow = false;
    } else rn.shadowMap.needsUpdate = false;
    if (this.usePost && this.composer) this.composer.render();
    else rn.render(this.scene, this.camera);
  }
}