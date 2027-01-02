// ══════════════════════════════════════════════════════════════════════════════
// CS3D v4.74 · authorcard.js —— 作者名片「关于作者」（AUTHORCARD_VERSION = '4.74'）
//   ① 作者资料（AUTHOR）：代号 zyf · GitHub @zyf375 · 项目仓库 github.com/zyf375/CS3D · 简介 · 格言
//   ② 全屏作者名片弹窗 #ac-modal：头像徽章 + 名片信息格 + 技术栈 + 开发历程时间线 + 操作按钮
//      —— 入口：主菜单「👤 作者」按钮 / 设置 → 关于 底部作者条 / 设置 → 👤 作者 页签
//   ③ 设置页新增「👤 作者」页签（#author-pane）：同一份资料以整页卡片形式展示，方便截图与查阅
//   ④ 复制 / 打开：复制仓库链接、复制作者名片（navigator.clipboard → textarea 兜底）、打开 GitHub 仓库
//   ⑤ 接口：G.author.info() / text() / open() / close() / toggle() / openSettings() / copyText() / openRepo()
// ══════════════════════════════════════════════════════════════════════════════
export const AUTHORCARD_VERSION = '4.74';
export const AUTHORCARD_INFO = { name: '作者名片', en: 'ABOUT THE AUTHOR', version: '4.74' };

const $ = (id) => document.getElementById(id);

/* ───────────── 作者资料（关于介绍作者 · zyf） ───────────── */
export const AUTHOR = {
  id: 'zyf',
  name: 'zyf',
  handle: '@zyf375',
  role: '作者 · 独立开发者',
  title: 'CS3D 作者',
  project: 'CS3D · 局域网 3D 反恐精英',
  github: 'zyf375',
  repoLabel: 'github.com/zyf375/CS3D',
  repo: 'https://github.com/zyf375/CS3D',
  profile: 'https://github.com/zyf375',
  version: AUTHORCARD_VERSION,
  copyright: '© 2027 zyf · CS3D',
  motto: '把想法一行行写成能跑的世界 —— CS3D 还在继续。',
  bio: [
    'zyf，CS3D 的作者与独立开发者（GitHub @zyf375）。从第一版局域网对战原型开始，独立负责玩法设计、建模、物理、网络、界面与打包发布。',
    '项目从 164m 的小城一路迭代到 720m 岛屿都会与 4 张战区地图：36 种武器、Rapier3D 真实物理、可破坏建筑、四层地下世界、多地图与自研 Electron 桌面终端 —— 每一个版本都还在继续打磨。',
  ],
  tags: ['🎮 CS3D 作者', '🧩 独立开发', '🐙 GitHub @zyf375', '📦 v' + AUTHORCARD_VERSION],
};

/* 名片信息格（标签 · 值） */
export const FACTS = [
  ['代号', 'zyf'],
  ['身份', 'CS3D 作者 · 独立开发者'],
  ['GitHub', '@zyf375'],
  ['项目仓库', 'github.com/zyf375/CS3D'],
  ['当前版本', 'v' + AUTHORCARD_VERSION + ' · 作者名片'],
  ['支持平台', 'Windows · Linux · 浏览器'],
];

/* 技术栈 */
export const TECH = [
  ['three.js · WebGL2', '实时渲染 / PBR 材质 / 物理天空 / GTAO / Bloom'],
  ['Rapier3D · WASM', '刚体 / 碰撞 / 布娃娃 / 爆炸冲击波'],
  ['Node.js + ws', '联机服务 / 房间同步 / 局域网发现 / WebRTC P2P 信令'],
  ['Electron', '自研桌面终端（Windows / Linux 双端）'],
  ['原生 Canvas / CSS', 'HUD / 界面 / 小地图 / 作者名片'],
  ['程序化建模', '建筑 / 载具 / 枪械 / 人物贴图均由代码生成'],
];

/* 开发历程（真实版本里程碑） */
export const MILESTONES = [
  ['v1.3', '霓虹城大都会', '164m 起步城市 · 16 个街区 · 8 栋可进入建筑'],
  ['v2.0', '可破坏建筑', '砖墙板 / 塌楼 / 空地搭掩体 / 建筑材料'],
  ['v2.5', '地下世界', '四层地下城 · 地铁 1/2 号线'],
  ['v4.33', '自研桌面终端', 'Electron 独立窗口，不再依赖浏览器'],
  ['v4.39', '高楼 2.0', '6 栋高楼真实楼层 · 136 间功能房 · 可碎玻璃'],
  ['v4.52', '活城 3.0', 'NPC 之间自由交谈 · 3D 气泡对话'],
  ['v4.69', '多地图', '霓虹城 · 全域 / 星港 / 航天基地 / 雾隐岛 + 地图管理器'],
  ['v4.72', '道路 2.0 + 统一引擎', 'roadpro.js 道路全细节 · engcore.js 统一物理 / 渲染管理'],
  ['v4.73', '操作界面 2.0 + 逻辑 2.0', 'uihub.js 按键指南 / 准星 / HUD 缩放 · logicpro.js 伤害数字 / 连杀 / 自动换弹'],
  ['v4.74', '作者名片', 'authorcard.js —— 关于作者 zyf（本次）'],
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* 复制作者名片文本 */
export const AUTHOR_CARD_TEXT =
  `【CS3D 作者名片】\n代号：zyf（${AUTHOR.handle}）\n身份：${AUTHOR.role}\n项目：${AUTHOR.project}\nGitHub：${AUTHOR.repoLabel}\n版本：v${AUTHORCARD_VERSION}\n「${AUTHOR.motto}」`;

export class AuthorCard {
  constructor(G) {
    this.G = G;
    this.isOpen = false;
    this.onClose = null;
    this.stats = { opens: 0, copies: 0, githubOpens: 0, tabs: 0 };
    this._toastT = 0;
    this._bindKeys();
    this.mountSettings();
    this.mountAboutStrip();
  }

  /* ───────────── 公共片段 ───────────── */
  _ava(cls) { return `<span class="ac-ava${cls ? ' ' + cls : ''}" aria-hidden="true"><b>${esc(AUTHOR.name)}</b><em>${esc(AUTHOR.handle)}</em></span>`; }
  _bioHTML() { return AUTHOR.bio.map((p) => `<p>${esc(p)}</p>`).join(''); }
  _factsHTML() { return FACTS.map(([k, v]) => `<div class="ac-fact"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join(''); }
  _techHTML() { return TECH.map(([k, d]) => `<div class="ac-tech-i"><b>${esc(k)}</b><em>${esc(d)}</em></div>`).join(''); }
  _mileHTML() {
    return MILESTONES.map(([v, t, d]) => `<li class="${v === 'v' + AUTHORCARD_VERSION ? 'cur' : ''}"><b>${esc(v)}</b><div><strong>${esc(t)}</strong><em>${esc(d)}</em></div></li>`).join('');
  }
  _tagsHTML() { return AUTHOR.tags.map((t) => `<span>${esc(t)}</span>`).join(''); }

  /* ───────────── ② 全屏作者名片弹窗 ───────────── */
  _ensureModal() {
    if ($('ac-modal')) return;
    const el = document.createElement('div');
    el.id = 'ac-modal'; el.className = 'hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '关于作者 zyf');
    el.innerHTML = `
      <div class="acm-box">
        <button type="button" class="acm-x" id="acm-close" title="关闭（Esc）">✕</button>
        <div class="acm-hero">
          ${this._ava('ac-ava-lg')}
          <div class="acm-hero-txt">
            <div class="acm-kicker">👤 关于作者 · ABOUT THE AUTHOR</div>
            <h3 class="acm-name">${esc(AUTHOR.name)} <small>${esc(AUTHOR.handle)}</small></h3>
            <div class="acm-role">${esc(AUTHOR.role)} · ${esc(AUTHOR.title)}</div>
            <div class="acm-motto">「${esc(AUTHOR.motto)}」</div>
          </div>
          <div class="acm-tags">${this._tagsHTML()}</div>
        </div>
        <div class="acm-body">
          <section class="acm-sec acm-sec-bio"><h5>📝 作者简介</h5>${this._bioHTML()}</section>
          <section class="acm-sec"><h5>🪪 作者名片</h5><div class="acm-facts">${this._factsHTML()}</div></section>
          <section class="acm-sec"><h5>🧱 技术栈</h5><div class="acm-tech">${this._techHTML()}</div></section>
          <section class="acm-sec acm-sec-mile"><h5>🚀 开发历程</h5><ol class="acm-mile">${this._mileHTML()}</ol></section>
        </div>
        <div class="acm-foot">
          <div class="acm-btns">
            <button type="button" class="btn tiny primary" id="acm-open-gh">🐙 打开 GitHub 仓库</button>
            <button type="button" class="btn tiny" id="acm-copy-repo">📋 复制仓库链接</button>
            <button type="button" class="btn tiny" id="acm-copy-card">🪪 复制作者名片</button>
          </div>
          <span class="acm-copyr">${esc(AUTHOR.copyright)} · v${esc(AUTHORCARD_VERSION)}</span>
        </div>
        <div class="acm-toast hidden" id="acm-toast"></div>
      </div>`;
    document.body.appendChild(el);
    el.querySelector('#acm-close').addEventListener('click', () => this.close());
    el.addEventListener('click', (e) => { if (e.target === el) this.close(); });
    el.querySelector('#acm-open-gh').addEventListener('click', () => this.openRepo());
    el.querySelector('#acm-copy-repo').addEventListener('click', () => this.copyText(AUTHOR.repo));
    el.querySelector('#acm-copy-card').addEventListener('click', () => this.copyText(AUTHOR_CARD_TEXT));
  }
  open() {
    if (this.isOpen) return;
    this._ensureModal();
    const el = $('ac-modal'); el.classList.remove('hidden');
    this.isOpen = true; this.stats.opens++;
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
    if (this.G && this.G.active && this.G.hud) { try { this.G.hud.chatOpen = false; } catch (e) {} }
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    const el = $('ac-modal'); if (el) el.classList.add('hidden');
    if (this.onClose) { try { this.onClose(); } catch (e) {} }
  }
  toggle() { this.isOpen ? this.close() : this.open(); }

  _bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); return; }
      const tg = e.target;
      if (!(tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA'))) { e.stopImmediatePropagation(); }
    }, true);
  }

  /* ───────────── ③ 设置页「👤 作者」页签 ───────────── */
  mountSettings() {
    const pane = $('author-pane'); if (!pane) return false;
    pane.innerHTML = `
      <div class="ac-page">
        <div class="ac-hero">
          ${this._ava('ac-ava-lg')}
          <div class="ac-hero-txt">
            <div class="ac-kicker">👤 关于作者 · ABOUT THE AUTHOR</div>
            <h3>${esc(AUTHOR.name)} <small>${esc(AUTHOR.handle)}</small></h3>
            <div class="ac-role">${esc(AUTHOR.role)} · ${esc(AUTHOR.title)}</div>
            <div class="ac-motto">「${esc(AUTHOR.motto)}」</div>
            <div class="ac-tags">${this._tagsHTML()}</div>
          </div>
        </div>
        <div class="ac-cols">
          <section class="ac-sec"><h5>📝 作者简介</h5>${this._bioHTML()}</section>
          <section class="ac-sec"><h5>🪪 作者名片</h5><div class="ac-facts">${this._factsHTML()}</div></section>
          <section class="ac-sec"><h5>🧱 技术栈</h5><div class="ac-tech">${this._techHTML()}</div></section>
          <section class="ac-sec"><h5>🚀 开发历程</h5><ol class="ac-mile">${this._mileHTML()}</ol></section>
        </div>
        <div class="ac-actions">
          <button type="button" class="btn tiny primary" id="ac-open-modal">👤 打开作者名片</button>
          <button type="button" class="btn tiny" id="ac-copy-repo">📋 复制仓库链接</button>
          <button type="button" class="btn tiny" id="ac-copy-card">🪪 复制作者名片</button>
          <button type="button" class="btn tiny" id="ac-open-gh">🐙 打开 GitHub 仓库</button>
          <span id="ac-toast" class="ac-toast"></span>
        </div>
        <div class="ac-copyr">${esc(AUTHOR.copyright)} · 作者名片 v${esc(AUTHORCARD_VERSION)} · 仓库 ${esc(AUTHOR.repoLabel)}</div>
      </div>`;
    const on = (id, fn) => { const b = pane.querySelector('#' + id); if (b) b.addEventListener('click', fn); };
    on('ac-open-modal', () => this.open());
    on('ac-copy-repo', () => this.copyText(AUTHOR.repo));
    on('ac-copy-card', () => this.copyText(AUTHOR_CARD_TEXT));
    on('ac-open-gh', () => this.openRepo());
    this._settingsMounted = true;
    return true;
  }
  /* 直接打开 设置 → 👤 作者 */
  openSettings() {
    try { if (this.G && this.G._ui && this.G._ui.openSettings) { this.G._ui.openSettings('author'); this.stats.tabs++; return true; } } catch (e) {}
    return false;
  }

  /* ───────────── 设置 → 关于 页底部作者条 ───────────── */
  mountAboutStrip() {
    const about = document.querySelector('#settings-page .st-pane[data-pane="about"]'); if (!about) return false;
    if ($('ac-about-strip')) return true;
    const strip = document.createElement('div');
    strip.id = 'ac-about-strip'; strip.className = 'ac-strip';
    strip.innerHTML = `${this._ava('ac-ava-sm')}
      <div class="ac-strip-txt"><b>作者 zyf</b><em>${esc(AUTHOR.role)} · GitHub ${esc(AUTHOR.handle)} · ${esc(AUTHOR.repoLabel)}</em></div>
      <button type="button" class="btn tiny" id="ac-open-from-about">👤 查看作者名片</button>`;
    about.appendChild(strip);
    const b = strip.querySelector('#ac-open-from-about'); if (b) b.addEventListener('click', () => this.open());
    this._stripMounted = true;
    return true;
  }

  /* ───────────── ④ 复制 / 打开 ───────────── */
  _toast(msg) {
    const show = (el) => {
      if (!el) return;
      el.textContent = msg; el.classList.remove('hidden');
      clearTimeout(el._t); el._t = setTimeout(() => el.classList.add('hidden'), 2200);
    };
    show($('acm-toast'));
    const s = $('ac-toast'); if (s) { s.textContent = msg; clearTimeout(this._toastT); this._toastT = setTimeout(() => { s.textContent = ''; }, 2600); }
  }
  async copyText(text) {
    text = String(text == null ? '' : text);
    let ok = false;
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch (e) { ok = false; }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
      } catch (e) { ok = false; }
    }
    if (ok) this.stats.copies++;
    this._toast(ok ? '📋 已复制：' + (text.length > 40 ? text.slice(0, 40) + '…' : text) : '⚠ 复制失败，请手动选择文本复制');
    return ok;
  }
  openRepo() {
    try { this.stats.githubOpens++; window.open(AUTHOR.repo, '_blank', 'noopener,noreferrer'); return true; } catch (e) { return false; }
  }

  /* ───────────── ⑤ 接口 ───────────── */
  info() {
    return {
      version: AUTHORCARD_VERSION, author: AUTHOR.name, handle: AUTHOR.handle, role: AUTHOR.role,
      github: AUTHOR.github, repo: AUTHOR.repo, versionLabel: 'v' + AUTHORCARD_VERSION,
      isOpen: this.isOpen, opens: this.stats.opens, copies: this.stats.copies, githubOpens: this.stats.githubOpens,
      settingsMounted: !!this._settingsMounted, stripMounted: !!this._stripMounted, milestones: MILESTONES.length,
    };
  }
  text() { return `作者 zyf（GitHub @${AUTHOR.github}）· ${AUTHOR.repoLabel} · 名片打开 ${this.stats.opens} 次`; }
}
