// v3.3 观战系统 —— 自由飞行视角 + 跟随视角 + 观战面板（服务端用 spec 席位：不参战、不占队、不进战绩）
//   进入：主菜单「👁 观战」勾选 / 或跳过加入按钮旁的观战入口 → 服务器发 spec:true → welcome.spec = true
//   操作：自由视角 WASD 飞行 · 空格上升 · Ctrl 下降 · Shift 加速 · 鼠标转视角 · 滚轮调速
//         跟随视角：左键 / [ ] / Q E / 滚轮 切换目标 · F 在自由 ↔ 跟随 之间切换 · 面板点击玩家名也可跟随
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const TEAM_CN = { T: '恐怖分子', CT: '反恐精英' };

export class Spectator {
  constructor(G) {
    this.G = G;
    this.active = false;
    this.enabled = false;               // 鼠标已锁定
    this.mode = 'free';                 // free | follow
    this.pos = new THREE.Vector3(0, 52, 80);
    this.yaw = 0; this.pitch = -0.42;
    this.speed = 20;
    this.keys = new Set();
    this.target = null;
    this._fpos = new THREE.Vector3();   // 跟随视角的平滑机位（独立于 camera.position，避免被玩家 update 每帧重置打断）
    this._fvalid = false;
    this._hudT = 0; this._hudSig = '';
    this._notifyT = 0;
    this._bind();
  }

  /* ───────────── 生命周期 ───────────── */

  start() {
    this.active = true; this.enabled = false;
    this.mode = 'free'; this.target = null; this._fvalid = false;
    this.pos.set(0, 52, 80); this.yaw = 0; this.pitch = -0.42; this.speed = 20;
    this.keys.clear();
    document.body.classList.add('spec-mode');
    const el = $('spec-hud'); if (el) el.classList.remove('hidden');
    this._refreshHud(true);
  }

  stop() {
    this.active = false; this.enabled = false; this.keys.clear(); this.target = null; this.mode = 'free'; this._fvalid = false;
    document.body.classList.remove('spec-mode');
    const el = $('spec-hud'); if (el) el.classList.add('hidden');
    // 把镜头 FOV / 视角恢复成玩家默认（下次进战斗由 player.update 接管）
    try { const cam = this.G.engine.camera; cam.fov = 75; cam.updateProjectionMatrix(); cam.rotation.set(0, 0, 0); } catch (e) {}
  }

  /* ───────────── 目标名单 ───────────── */

  // 只把「真实联机玩家」作为观战目标（排除本地 NPC / 警察 / 训练假人 / 自己）
  _isReal(r) {
    if (!r || !r.info) return false;
    if (r.npc || r.cop || r.fixed || r.dummyHome) return false;
    if (r.id === this.G.myId) return false;
    const t = r.info.team;
    return t === 'T' || t === 'CT';
  }

  targets() {
    const out = [];
    const rp = (this.G.remote && this.G.remote.players) || null;
    if (!rp) return out;
    for (const r of rp.values()) if (this._isReal(r)) out.push(r);
    out.sort((a, b) => (a.info.team === b.info.team ? String(a.info.name).localeCompare(String(b.info.name)) : (a.info.team === 'T' ? -1 : 1)));
    return out;
  }

  _pickNext(dir, excludeId) {
    const list = this.targets().filter(r => r.id !== excludeId);
    if (!list.length) return null;
    return dir >= 0 ? list[0] : list[list.length - 1];
  }

  cycle(dir) {
    if (!this.active) return;
    const list = this.targets();
    if (!list.length) {
      const now = performance.now();
      if (now - this._notifyT > 1200) { this._notifyT = now; this.G.hud.notify('👁 当前没有可以跟随的玩家（可以先自由视角逛逛，有人进场后再切换）', ''); }
      return;
    }
    let idx = list.findIndex(r => r.id === this.target);
    idx = idx < 0 ? (dir >= 0 ? 0 : list.length - 1) : (idx + dir + list.length) % list.length;
    const r = list[idx];
    this.target = r.id; this._fvalid = false;
    this.mode = 'follow';
    this.G.hud.notify(`👁 跟随观战：${r.info.name}（${r.info.team === 'T' ? 'T 恐怖分子' : 'CT 反恐精英'}）· 左键 / [ ] 切换 · F 切回自由视角`, '');
    this._refreshHud(true);
  }

  follow(id) {
    if (!this.active) return;
    const r = this.G.remote && this.G.remote.players.get(id);
    if (!this._isReal(r)) return;
    this.target = id; this._fvalid = false; this.mode = 'follow';
    this.G.hud.notify(`👁 跟随观战：${r.info.name}`, '');
    this._refreshHud(true);
  }

  toggleMode() {
    if (!this.active) return;
    if (this.mode === 'follow') {
      this._fvalid = false; this._fvalidFromCam = false;
      // 跟随 → 自由：从当前镜头位置 / 朝向接着飞
      const cam = this.G.engine.camera;
      this.pos.copy(cam.position);
      this.yaw = cam.rotation.y; this.pitch = Math.max(-1.5, Math.min(1.5, cam.rotation.x));
      this.mode = 'free';
      this.G.hud.notify('👁 自由视角：WASD 飞行 · 空格/CTRL 升降 · SHIFT 加速 · 左键 / [ ] 挑选跟随目标', '');
      this._refreshHud(true);
    } else {
      if (!this.target || !this.targets().some(r => r.id === this.target)) { this.cycle(1); return; }
      this.mode = 'follow';
      this.G.hud.notify('👁 已切回跟随视角', '');
      this._refreshHud(true);
    }
  }

  /* ───────────── 输入 ───────────── */

  _bind() {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (this.G.hud && this.G.hud.chatOpen) return;
      this.keys.add(e.code);
      if (e.code === 'BracketRight' || e.code === 'KeyE') { this.cycle(1); e.preventDefault(); }
      else if (e.code === 'BracketLeft' || e.code === 'KeyQ') { this.cycle(-1); e.preventDefault(); }
      else if (e.code === 'KeyF') { this.toggleMode(); e.preventDefault(); }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (e) => {
      if (!this.active || !this.enabled) return;
      if (document.pointerLockElement !== this.G.engine.canvas) return;
      const s = 0.0022;
      this.yaw -= (e.movementX || 0) * s;
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - (e.movementY || 0) * s));
    });
    document.addEventListener('mousedown', (e) => {
      if (!this.active || !this.enabled) return;
      if (document.pointerLockElement !== this.G.engine.canvas) return;
      if (e.button === 0) this.cycle(1);
    });
    window.addEventListener('wheel', (e) => {
      if (!this.active || !this.enabled) return;
      if (document.pointerLockElement !== this.G.engine.canvas) return;
      if (this.mode === 'follow') this.cycle(e.deltaY > 0 ? 1 : -1);
      else { this.speed = Math.max(6, Math.min(90, this.speed + (e.deltaY > 0 ? -4 : 4))); this._refreshHud(true); }
    }, { passive: true });
    const list = $('spec-list');
    if (list) list.addEventListener('click', (e) => {
      const row = e.target.closest('[data-spec-id]');
      if (row) this.follow(row.dataset.specId);
    });
  }

  /* ───────────── 每帧更新相机 ───────────── */

  update(dt, t) {
    if (!this.active) return;
    const G = this.G, cam = G.engine.camera;
    // 观战时第一人称枪模必须藏起来（玩家 update 每帧会把它设回可见）
    if (G.player && G.player.vm && G.player.vm.visible) G.player.vm.visible = false;
    if (G.player && G.player.scopeLevel) { try { G.player.scopeLevel = 0; G.hud.setScope(0, null); } catch (e) {} }

    if (this.mode === 'follow') {
      let r = this.target ? G.remote.players.get(this.target) : null;
      if (!this._isReal(r)) {
        const nx = this._pickNext(1, this.target);
        if (nx) { r = nx; this.target = nx.id; this._refreshHud(true); }
        else { r = null; this.mode = 'free'; this._refreshHud(true); }
      }
      if (r) {
        const ry = r.yaw || 0;
        const fx = -Math.sin(ry), fz = -Math.cos(ry);
        const back = 5.2, up = 2.7;
        const tx = r.x - fx * back, tz = r.z - fz * back;
        const ty = (r.y || 0) + up;
        if (!this._fvalid) {
          // 第一次跟随时从当前镜头位置平滑滑过去；换目标时直接贴到目标身后
          if (!this._fvalidFromCam) { this._fpos.copy(cam.position); this._fvalidFromCam = true; }
          this._fvalid = true;
        }
        const k = 1 - Math.exp(-dt * 9);
        this._fpos.x += (tx - this._fpos.x) * k;
        this._fpos.y += (ty - this._fpos.y) * k;
        this._fpos.z += (tz - this._fpos.z) * k;
        cam.position.copy(this._fpos);
        cam.lookAt(r.x, (r.y || 0) + 1.45, r.z);
        if (cam.fov !== 68) { cam.fov = 68; cam.updateProjectionMatrix(); }
      }
    } else {
      const k = this.keys, sp = this.speed * ((k.has('ShiftLeft') || k.has('ShiftRight')) ? 2.8 : 1);
      const cp = Math.cos(this.pitch), spch = Math.sin(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      const fx = -sy * cp, fy = spch, fz = -cy * cp;      // 前
      const rx = cy, rz = -sy;                             // 右
      let mx = 0, my = 0, mz = 0;
      if (k.has('KeyW') || k.has('ArrowUp')) { mx += fx; my += fy; mz += fz; }
      if (k.has('KeyS') || k.has('ArrowDown')) { mx -= fx; my -= fy; mz -= fz; }
      if (k.has('KeyD') || k.has('ArrowRight')) { mx += rx; mz += rz; }
      if (k.has('KeyA') || k.has('ArrowLeft')) { mx -= rx; mz -= rz; }
      if (k.has('Space')) my += 1;
      if (k.has('ControlLeft') || k.has('KeyC')) my -= 1;
      const len = Math.hypot(mx, my, mz);
      if (len > 0.0001) {
        this.pos.x += (mx / len) * sp * dt;
        this.pos.y += (my / len) * sp * dt;
        this.pos.z += (mz / len) * sp * dt;
      }
      this.pos.x = Math.max(-462, Math.min(462, this.pos.x));
      this.pos.z = Math.max(-462, Math.min(462, this.pos.z));
      this.pos.y = Math.max(0.6, Math.min(230, this.pos.y));
      cam.position.copy(this.pos);
      if (cam.rotation.order !== 'YXZ') cam.rotation.order = 'YXZ';
      cam.rotation.set(this.pitch, this.yaw, 0);
      if (cam.fov !== 75) { cam.fov = 75; cam.updateProjectionMatrix(); }
    }

    // 观战面板 4Hz 刷新
    this._hudT += dt;
    if (this._hudT >= 0.25) { this._hudT = 0; this._refreshHud(false); }
  }

  /* ───────────── 观战面板（HUD） ───────────── */

  _refreshHud(force) {
    if (!this.active) return;
    const el = $('spec-hud'); if (!el) return;
    const list = this.targets();
    const cur = this.target ? this.G.remote.players.get(this.target) : null;
    const modeTxt = this.mode === 'follow' && cur
      ? `跟随：<b>${esc(cur.info.name)}</b>（${cur.info.team === 'T' ? 'T' : 'CT'} · ${cur.alive ? '存活' : '阵亡'}）`
      : `自由视角 · 速度 ${Math.round(this.speed)} m/s`;
    const cnt = `场上 ${list.length} 人`;
    let rows = '';
    for (const r of list) {
      const inf = r.info; const isT = inf.team === 'T';
      const st = r.alive ? '<i class="sl-live">存活</i>' : '<i class="sl-dead">阵亡</i>';
      const lives = inf.lives !== undefined ? ` · 命 ${inf.lives}` : '';
      rows += `<div class="sl-row${r.id === this.target && this.mode === 'follow' ? ' on' : ''}" data-spec-id="${escAttr(r.id)}">
        <span class="sl-team ${isT ? 't' : 'ct'}">${isT ? 'T' : 'CT'}</span>
        <span class="sl-name">${esc(inf.name)}</span>
        ${st}<span class="sl-kd">K ${inf.kills || 0}${lives}</span></div>`;
    }
    if (!rows) rows = '<div class="sl-empty">暂无参战玩家<br>（可以先自由飞行看城市，有人进场后点名字跟随）</div>';
    const sig = modeTxt + '|' + cnt + '|' + rows;
    if (!force && sig === this._hudSig) return;
    this._hudSig = sig;
    const info = $('spec-info'), cntEl = $('spec-count'), listEl = $('spec-list');
    if (info) info.innerHTML = modeTxt;
    if (cntEl) cntEl.textContent = cnt;
    if (listEl) listEl.innerHTML = rows;
  }
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function escAttr(s) { return esc(s).replace(/'/g, '&#39;'); }