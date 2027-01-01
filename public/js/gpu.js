// ═══════════════════════════════════════════════════════════════════════════
// v4.28：GPU 渲染探测 · 画质推荐（gpu.js）
//   ① probeGPU()      —— 探测当前浏览器能否用「硬件 GPU 渲染」（WebGL2 + failIfMajorPerformanceCaveat 硬加速探针）
//                        返回 { name 显卡名, vendor, soft 是否软件渲染, hw 是否真硬件加速, webgl2, webgpu, maxTex, aniso, cores, memory, tier }
//                        tier：'discrete' 独显 · 'integrated' 核显/集显 · 'soft' 软件渲染（SwiftShader / llvmpipe / Basic Render…）
//   ② recommendQuality(probe) —— 按显卡类型 + CPU 核数 / 内存推荐默认画质档：独显→high · 核显→medium · 弱机→low · 软件渲染→cpu
//   ③ 档位常量：GPU_QUALITIES（低/中/高/极致 4 个 GPU 档）· QUALITY_LABEL（中文短标签，用于首页按钮 / F10 面板）
// ═══════════════════════════════════════════════════════════════════════════

export const GPU_QUALITIES = ['low', 'medium', 'high', 'ultra'];
export const QUALITY_LABEL = { cpu: 'CPU 极速', low: '低（流畅）', medium: '中（均衡）', high: '高（推荐）', ultra: '极致（发烧）' };

const SOFT_RE = /swiftshader|llvmpipe|softpipe|software|softpipeline|basic render|swangle|mesa offscreen|microsoft basic/i;
const DISCRETE_RE = /geforce|rtx|gtx|quadro|radeon( rx| pro| vega)?|rx \d{3,4}|firepro|arc a\d|apple m[1-9]|tesla|titan/i;

export function shortGPUName(name, max = 46) {
  let s = String(name || '').trim();
  // 去掉 ANGLE (...) 外壳：ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11) → NVIDIA GeForce RTX 3060
  const m = s.match(/^ANGLE \((.+)\)$/i);
  if (m) {
    const parts = m[1].split(',').map((x) => x.trim()).filter(Boolean);
    const cand = parts.find((x) => DISCRETE_RE.test(x)) || parts[1] || parts[0];
    if (cand) s = cand;
  }
  s = s.replace(/\s*(direct3d\d+|vs_\d+_\d+|ps_\d+_\d+|opengl.*|\(0x[0-9a-f]+\))\s*/gi, ' ').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

export function probeGPU() {
  const out = {
    name: '', vendor: '', soft: false, hw: false, webgl2: false, webgpu: false,
    maxTex: 0, aniso: 0,
    cores: (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 0,
    memory: (typeof navigator !== 'undefined' && navigator.deviceMemory) || 0,
    tier: 'soft', ms: 0,
  };
  const t0 = (typeof performance !== 'undefined' ? performance.now() : 0);
  try {
    // ① 硬加速探针：failIfMajorPerformanceCaveat=true 时，只有真显卡加速才能建出 WebGL2 上下文
    //    （浏览器关闭「硬件加速」/ 无独显回退 SwiftShader 时这里会返回 null）
    const c1 = document.createElement('canvas');
    const g1 = c1.getContext('webgl2', { powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true })
      || c1.getContext('webgl', { powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
    if (g1) {
      out.hw = true; out.webgl2 = !!(c1.getContext('webgl2'));
      const l1 = g1.getExtension('WEBGL_lose_context'); if (l1) { try { l1.loseContext(); } catch (e) {} }
    }
  } catch (e) { /* 忽略 */ }
  try {
    // ② 常规上下文：读显卡名 / 能力，并判断是否软件渲染
    const c2 = document.createElement('canvas');
    const g = c2.getContext('webgl2') || c2.getContext('webgl');
    if (g) {
      const e = g.getExtension('WEBGL_debug_renderer_info');
      out.name = String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : (g.getParameter(g.RENDERER) || ''));
      out.vendor = String(e ? g.getParameter(e.UNMASKED_VENDOR_WEBGL) : (g.getParameter(g.VENDOR) || ''));
      out.soft = SOFT_RE.test(out.name) || SOFT_RE.test(out.vendor);
      if (c2.getContext('webgl2')) out.webgl2 = true;
      out.maxTex = g.getParameter(g.MAX_TEXTURE_SIZE) || 0;
      out.aniso = (g.getExtension('EXT_texture_filter_anisotropic') || g.getExtension('WEBKIT_EXT_texture_filter_anisotropic')) ? 1 : 0;
      const l = g.getExtension('WEBGL_lose_context'); if (l) { try { l.loseContext(); } catch (e) {} }
    }
  } catch (e) { /* 忽略 */ }
  try { out.webgpu = !!(typeof navigator !== 'undefined' && navigator.gpu); } catch (e) {}
  if (out.soft || !out.name) out.tier = 'soft';
  else if (!out.hw) out.tier = 'soft';                       // 有显卡名但硬加速探针失败 → 仍按软件渲染处理（浏览器关了硬件加速）
  else if (DISCRETE_RE.test(out.name)) out.tier = 'discrete';
  else out.tier = 'integrated';
  out.ms = Math.round(((typeof performance !== 'undefined' ? performance.now() : 0) - t0) * 10) / 10;
  return out;
}

export function recommendQuality(p) {
  if (!p || p.tier === 'soft') return 'cpu';
  const weak = (p.cores > 0 && p.cores <= 4) || (p.memory > 0 && p.memory <= 4);
  if (p.tier === 'discrete') return weak ? 'medium' : 'high';
  return weak ? 'low' : 'medium';
}

// 首页 GPU 状态条文案
export function gpuStatusText(p, quality) {
  const cpu = quality === 'cpu';
  const nm = shortGPUName(p && p.name) || '未知显卡';
  const soft = !p || p.tier === 'soft';
  if (soft) {
    const desk = typeof window !== 'undefined' && !!window.cs3dDesktop;
    return cpu
      ? { cls: 'soft', text: desk
          ? `当前：CPU 软件渲染（${nm}）· 未检测到硬件 GPU → 已用 CPU 极速档（虚拟机 / 远程桌面 / 未装显卡驱动时属正常；有独显的电脑装好显卡驱动后重启 CS3D 客户端即可启用 GPU 渲染）`
          : `当前：CPU 软件渲染（${nm}）· 无硬件 GPU 加速 → 已用 CPU 极速档（有独显的电脑请到浏览器设置里开启「使用图形加速」再重启）` }
      : { cls: 'warn', text: desk
          ? `⚠ GPU 未启用：CS3D 桌面终端内置内核正在用软件渲染（${nm}）→ 请更新显卡驱动后重启客户端，或切回 CPU 极速档`
          : `⚠ GPU 未启用：浏览器正在用软件渲染（${nm}）→ 请在浏览器设置开启「硬件加速 / 使用图形加速」并重启浏览器，或切回 CPU 极速档` };
  }
  if (cpu) return { cls: 'cpu', text: `GPU 可用（${p.tier === 'discrete' ? '独显' : '核显'} · ${nm}）· 当前手动选了 CPU 极速档` };
  return { cls: 'gpu', text: `GPU 硬件加速已启用（WebGL2）· ${p.tier === 'discrete' ? '独显' : '核显'} · ${nm}` };
}
