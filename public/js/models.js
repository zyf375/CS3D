// v1.7 外部 CC0 模型库（Kenney Furniture Kit · CC0-1.0 · 来源 flockbay.com / kenney.nl）
// GLB 文件已随包放在 public/models/furniture/（离线可用，不需要联网）；manifest.json 列出 slug → file。
// 用法：map.js 里 { type:'glb', model:'desk', x, z, rot, h } → this.models.request(...)；
//       模型加载完成前请求先进队列，全部就绪后统一落位。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export class ModelLib {
  constructor(scene) {
    this.scene = scene;
    this.tpl = new Map();      // slug → 归一化模板 Group（底面 y=0、XZ 居中）
    this.meta = new Map();     // slug → { w, h, d }（米，缩放前）
    this.reqs = [];
    this.total = 0; this.loaded = 0; this.ready = false; this.failed = 0;
    this.group = new THREE.Group(); this.group.name = 'glb-models';
    scene.add(this.group);
  }

  load() {
    if (this._loading) return;
    this._loading = true;
    fetch('models/furniture/manifest.json').then(r => r.json()).then((man) => {
      const keys = Object.keys(man);
      this.total = keys.length;
      if (!this.total) { this.ready = true; this._flush(); return; }
      const loader = new GLTFLoader();
      for (const key of keys) {
        loader.load('models/furniture/' + man[key].file, (gltf) => {
          try { this._prep(key, gltf.scene); } catch (e) { this.failed++; }
          this._done();
        }, undefined, () => { this.failed++; this._done(); });
      }
    }).catch((e) => { console.warn('[models] manifest 加载失败（使用程序化家具）', e); this.ready = true; this._flush(); });
  }
  _done() {
    this.loaded++;
    if (this.loaded >= this.total) { this.ready = true; this._flush(); }
  }

  _prep(key, root) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        // 让卡通低模材质吃上 PBR 光照：略粗糙、少金属，避免塑料反光
        if (m.roughness !== undefined) m.roughness = Math.min(0.95, Math.max(0.5, (m.roughness || 0.8) + 0.15));
        if (m.metalness !== undefined) m.metalness = Math.min(0.25, m.metalness || 0);
        m.flatShading = false; m.needsUpdate = true;
      }
    });
    const bb = new THREE.Box3().setFromObject(root);
    const sz = new THREE.Vector3(); bb.getSize(sz);
    if (!(sz.y > 1e-4)) return;
    root.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
    const wrap = new THREE.Group(); wrap.name = 'glb:' + key; wrap.add(root);
    this.tpl.set(key, wrap); this.meta.set(key, { w: sz.x, h: sz.y, d: sz.z });
  }

  // 请求放置一个模型（加载前排队；加载后自动落位）。返回已落位的 Group 或 null
  request(key, o) {
    if (this.tpl.has(key)) return this.place(key, o);
    this.reqs.push([key, o]);
    return null;
  }
  _flush() {
    for (const [key, o] of this.reqs) this.place(key, o);
    this.reqs.length = 0;
  }

  // o: { x, y, z, rot, h?, w?, scale? }  h = 期望高度(米) / w = 期望最大水平边长 / scale = 直接缩放
  place(key, o) {
    const tpl = this.tpl.get(key); if (!tpl) return null;
    const m = this.meta.get(key);
    const g = tpl.clone(true);
    let s = 1;
    if (o.h) s = o.h / m.h;
    else if (o.w) s = o.w / Math.max(m.w, m.d, 1e-4);
    else if (o.scale) s = o.scale;
    g.scale.setScalar(s);
    g.position.set(o.x, o.y !== undefined ? o.y : 0.15, o.z);
    g.rotation.y = o.rot || 0;
    g.userData.model = key; g.userData.size = { w: m.w * s, h: m.h * s, d: m.d * s };
    this.group.add(g);
    return g;
  }
}