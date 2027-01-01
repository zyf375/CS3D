/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v2.6 · story.js —— 故事模式《黑箱档案》（StorySystem）
 *  · 单机剧情战役 · 6 章完整故事：失踪的线人 → 1314 的房卡 → 黑箱研究所 → 地铁惊魂 → 远古遗迹 → 终章 · 黑箱核心
 *  · 对话字幕（F / 空格 / 点击 推进，超时自动推进）、任务目标追踪（前往 / 击杀 / 交互）、3D 光柱路径点、雷达标记
 *  · 章节敌人：黑曜雇佣兵 / 黑箱保安 / 守墓者 / 零号·黑箱（会开火、有命中判定与受击反馈）
 *  · 进度存 localStorage（cs3d_story_v26），主菜单可挑选已解锁章节
 *  · v4.42：全模式「不传送」—— 章节衔接保留玩家当前位置 / 装备 / 金钱，自行跑图前往下一目标；阵亡原地（最后安全落点）重新部署
 * ═══════════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';

export const STORY_SAVE = 'cs3d_story_v26';
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// 敌人默认值
const E = (o) => Object.assign({ hp: 140, dmg: 8, range: 26, fireEvery: 2.2, acc: 0.42, boss: false, yaw: Math.PI }, o);

/* ══════════════════════════ 剧情数据《黑箱档案》 ══════════════════════════ */
export const CHAPTERS = [
  /* ───────────── 第一章 ───────────── */
  {
    title: '第一章 · 失踪的线人', sub: 'NEON CITY · 23:40 · 内城南区',
    spawn: { x: 0, y: 0, z: 23.5, yaw: 0 },
    intro: [
      { who: '北辰 · 指挥官', text: '夜枭，听得到吗？老猫失联了——已经整整 14 个小时。' },
      { who: '北辰 · 指挥官', text: '他最后发回的定位在霓虹城，内城西南角的 24H 便利店。他留了东西在那儿。' },
      { who: '夜枭', text: '……老猫从来不玩失踪。我去看看。' },
      { who: '北辰 · 指挥官', text: '小心。这座岛最近多了些不该出现的人——黑曜资本的雇佣兵。' },
    ],
    enemies: [
      E({ id: 'e1', name: '黑曜雇佣兵', x: -8.5, y: 0, z: -41, hp: 130 }),
      E({ id: 'e2', name: '黑曜雇佣兵', x: -21.5, y: 0, z: -40.5, hp: 130 }),
    ],
    objectives: [
      { type: 'goto', text: '前往内城西南角的 24H 便利店门口', x: -15, y: 0, z: -35.2, r: 5.5 },
      {
        type: 'interact', text: '进店搜查收银台，找到老猫留下的东西', x: -15, y: 0, z: -45, r: 9, t: 1.8, prompt: '按 F 搜查收银台',
        onDone: (S) => {
          S.give('intel_usb', 1, '情报 U 盘');
          S.say([
            { who: '老猫 · 录音', text: '「夜枭，如果你听到这段话，说明我已经暴露了。」' },
            { who: '老猫 · 录音', text: '「把 U 盘带给北辰。『黑箱』的入口……在军区的金库。」' },
          ]);
        },
      },
      { type: 'goto', text: '从地铁 3 号口撤离（内城西北角）', x: -22, y: 0, z: -13, r: 4.5 },
    ],
    outro: [
      { who: '北辰 · 指挥官', text: 'U 盘解密出来了——只有一行字：「金库 · 1314」。' },
      { who: '北辰 · 指挥官', text: '1314 是霓虹酒店的房间号。老猫把钥匙藏在了他的老据点里。' },
    ],
  },

  /* ───────────── 第二章 ───────────── */
  {
    title: '第二章 · 1314 的房卡', sub: 'NEON CITY · 次日 01:10 · 霓虹酒店 / 联合军事基地',
    spawn: { x: -22, y: 0, z: -9.5, yaw: 0 },
    intro: [
      { who: '北辰 · 指挥官', text: '霓虹酒店，内城西北角。1314 房被老猫包了整整一个月。' },
      { who: '北辰 · 指挥官', text: '前台应该留了房卡。拿到它，然后去东外城的军械库金库。' },
    ],
    enemies: [
      E({ id: 'e1', name: '黑曜雇佣兵', x: -46.5, y: 0, z: -10.5, hp: 140 }),
      E({ id: 'e2', name: '黑曜雇佣兵', x: -40.5, y: 0, z: -19.0, hp: 140 }),
      E({ id: 'e3', name: '黑曜雇佣兵', x: 249, y: 0, z: 35, hp: 150 }),
      E({ id: 'e4', name: '黑曜雇佣兵', x: 264, y: 0, z: 36, hp: 150 }),
    ],
    objectives: [
      { type: 'goto', text: '前往西北角的「霓虹酒店」大堂', x: -44, y: 0, z: -4.5, r: 5 },
      {
        type: 'interact', text: '搜查前台，找到 1314 房的「门禁卡」', x: -44, y: 0, z: -14, r: 9, t: 1.8, prompt: '按 F 搜查前台',
        onDone: (S) => {
          S.give('keycard', 1, '门禁卡');
          S.say([
            { who: '老猫 · 便签', text: '「金库在东外城，联合军事基地的军械库。门禁卡只有一张，别弄丢了。」' },
          ]);
        },
      },
      {
        type: 'goto', text: '前往东外城「军械库」的金库门，用门禁卡刷开', x: 260, y: 0, z: 38.5, r: 5,
        onDone: (S) => {
          if (S.G.items.inv.count('keycard')) S.G.items.inv.remove('keycard', 1);
          if (S.G.openDoor) S.G.openDoor('door_armory');
          S.give('sdoc', 1, '黑箱施工档案');
          S.say([
            { who: '夜枭', text: '门禁卡对上了。金库——开了。' },
            { who: '夜枭', text: '「黑箱研究所 · B3」。入口在地下——中央站 B2 的楼梯，直通研究所后门。' },
          ]);
        },
      },
    ],
    outro: [
      { who: '北辰 · 指挥官', text: '施工档案是真的。黑曜资本在岛的地下三层，建了一座「黑箱研究所」。' },
      { who: '北辰 · 指挥官', text: '从中央站 1 号口下去。别惊动任何人。' },
    ],
  },

  /* ───────────── 第三章 ───────────── */
  {
    title: '第三章 · 黑箱研究所', sub: 'BLACKBOX LAB · B3 · 02:45',
    spawn: { x: -22, y: 0, z: 9.2, yaw: Math.PI },
    intro: [
      { who: '北辰 · 指挥官', text: '地铁中央站 1 号口在你北边。从 B1 商业街的楼梯下到 B2，再往北下到 B3。' },
      { who: '夜枭', text: '进了。通风管道的声音……这里在运转，而且功率很大。' },
    ],
    enemies: [
      E({ id: 'e1', name: '黑箱保安', x: -22, y: -16, z: -19, hp: 140 }),
      E({ id: 'e2', name: '黑箱保安', x: -26.5, y: -16, z: -8.5, hp: 150 }),
      E({ id: 'e3', name: '黑箱保安', x: -16.5, y: -16, z: -8.5, hp: 150 }),
      E({ id: 'e4', name: '黑箱保安', x: -17, y: -16, z: -1.5, hp: 150 }),
    ],
    objectives: [
      { type: 'goto', text: '进入地铁 1 号口（内城中央 · 西北角）', x: -22, y: 0, z: 11.5, r: 3.6 },
      { type: 'goto', text: '沿 B2 楼梯下到 B3「黑箱研究所 · 反应堆大厅」', x: -21.5, y: -16, z: -6, r: 8.2 },
      { type: 'kill', text: '肃清反应堆大厅的黑箱保安 ×3', ids: ['e2', 'e3', 'e4'] },
      {
        type: 'interact', text: '在主控台拷贝「样本数据」', x: -24.2, y: -16, z: -10.2, r: 5, t: 2.2, prompt: '按 F 拷贝数据',
        onDone: (S) => {
          S.give('ssd', 1, '样本数据（SSD）');
          S.say([
            { who: '夜枭', text: '……这些「样本」不是矿石，是神经信号。全岛居民的神经接口。' },
            { who: '北辰 · 指挥官', text: '黑箱在用整座岛的人做实验。核心的供能来自地底更深处——B4「远古遗迹」。' },
          ]);
        },
      },
    ],
    outro: [
      { who: '北辰 · 指挥官', text: '研究所的记录提到一个代号：「深渊之眼」。它在 B4 遗迹的祭坛下面。' },
      { who: '北辰 · 指挥官', text: '去东边的地下街入口，从东竖井下泵房，再下 B4。中央站那边——黑曜已经封了。' },
    ],
  },

  /* ───────────── 第四章 ───────────── */
  {
    title: '第四章 · 地铁惊魂', sub: 'UNDERGROUND · 东竖井 → 泵房 → B4',
    spawn: { x: 20, y: 0, z: -10, yaw: 0 },
    intro: [
      { who: '北辰 · 指挥官', text: '黑曜派了一支「清道夫」小队封了泵房。别跟他们纠缠——当然，能解决就解决。' },
      { who: '夜枭', text: '东地下街入口在岛的东侧。从东地下街的「东竖井」直下泵房——走。' },
    ],
    enemies: [
      E({ id: 'e1', name: '清道夫', x: 67.6, y: -4, z: 18, hp: 150 }),
      E({ id: 'e2', name: '清道夫', x: 56, y: -16, z: 13, hp: 160 }),
      E({ id: 'e3', name: '清道夫', x: 61, y: -16, z: 19, hp: 160 }),
      E({ id: 'e4', name: '清道夫', x: 73.5, y: -22, z: 16, hp: 160 }),
    ],
    objectives: [
      { type: 'goto', text: '前往岛东侧的「东地下街」入口', x: 67.6, y: 0, z: 16, r: 4.2 },
      { type: 'goto', text: '沿东地下街的「东竖井」下到 B3「泵房」', x: 58, y: -16, z: 16, r: 4.5 },
      { type: 'kill', text: '击退泵房的黑曜「清道夫」小队 ×3', ids: ['e2', 'e3', 'e4'] },
      { type: 'goto', text: '沿泵房东侧楼梯下到 B4「远古遗迹 · 主厅」', x: 89, y: -22, z: 13, r: 5.5 },
    ],
    outro: [
      { who: '夜枭', text: '……这里不是人造的。石柱上的纹路，和黑箱核心的外壳一模一样。' },
      { who: '北辰 · 指挥官', text: '远古遗迹比研究所早了几千年。黑曜只是找到了它，然后把它接进了电网。' },
      { who: '北辰 · 指挥官', text: '三件圣物被搬到了大厅四周。把它们放回中央祭坛——祭坛下面就是深渊之眼。' },
    ],
  },

  /* ───────────── 第五章 ───────────── */
  {
    title: '第五章 · 远古遗迹', sub: 'ANCIENT RELIC · B4 · 04:20',
    spawn: { x: 89, y: -22, z: 8, yaw: Math.PI },
    intro: [
      { who: '北辰 · 指挥官', text: '大厅四角各有一件圣物：西南的黄金面具、东南的法老权杖、东北的太阳金轮。' },
      { who: '北辰 · 指挥官', text: '全部带回祭坛供奉。小心——遗迹里的东西，不一定欢迎活人。' },
    ],
    enemies: [
      E({ id: 'boss1', name: '守墓者 · 阿努比斯', x: 90, y: -22, z: 23, hp: 950, dmg: 13, range: 36, fireEvery: 1.9, acc: 0.5, boss: true, spawnOn: 'obj4' }),
      E({ id: 'boss2', name: '木乃伊守卫', x: 84, y: -22, z: 22, hp: 170, dmg: 9, spawnOn: 'obj4' }),
      E({ id: 'boss3', name: '木乃伊守卫', x: 96, y: -22, z: 22, hp: 170, dmg: 9, spawnOn: 'obj4' }),
    ],
    objectives: [
      { type: 'goto', text: '取回圣物「黄金面具」（主厅西南角）', x: 80.5, y: -22, z: 7.5, r: 3.4 },
      { type: 'goto', text: '取回圣物「法老权杖」（主厅东南角）', x: 99.5, y: -22, z: 8.0, r: 3.4 },
      { type: 'goto', text: '取回圣物「太阳金轮」（主厅东北角）', x: 100, y: -22, z: 27.5, r: 3.4 },
      {
        type: 'interact', text: '把三件圣物供上中央祭坛', x: 90, y: -22, z: 17, r: 6.2, t: 2.4, prompt: '按 F 供奉圣物', tag: 'obj4',
        onDone: (S) => {
          S.spawnOn('obj4');
          S.say([
            { who: '？？？', text: '「……又有人，来动祂的祭品。」' },
            { who: '北辰 · 指挥官', text: '夜枭！祭坛后面的石棺炸开了——是「守墓者」！干掉它！' },
          ]);
        },
      },
      { type: 'kill', text: '击败苏醒的「守墓者」', ids: ['boss1', 'boss2', 'boss3'] },
    ],
    outro: [
      { who: '夜枭', text: '守墓者倒下了。祭坛裂开了——里面是一枚泛着紫光的水晶。' },
      { who: '北辰 · 指挥官', text: '「深渊之眼」。铭文写着：『黑箱即监牢』。' },
      { who: '北辰 · 指挥官', text: '回研究所，反应堆大厅。黑箱核心就在那下面。去结束这一切。' },
    ],
  },

  /* ───────────── 终章 ───────────── */
  {
    title: '终章 · 黑箱核心', sub: 'BLACKBOX CORE · B3 反应堆大厅 · 05:00',
    spawn: { x: -22, y: -16, z: -17, yaw: 0 },
    intro: [
      { who: '北辰 · 指挥官', text: '我不给你开后门了，夜枭。零号在 B3 反应堆大厅等你——从遗迹原路跑回去。' },
      { who: '北辰 · 指挥官', text: '路线：主厅西侧楼梯 → 泵房 → 东竖井旁的下水道 → 研究所。记住，他只是个科学家——但整个大厅都是他的「黑箱」。' },
    ],
    enemies: [
      E({ id: 'e1', name: '黑箱保安', x: -22, y: -16, z: -12.5, hp: 160 }),
      E({ id: 'g1', name: '零号护卫', x: -27, y: -16, z: -3.5, hp: 170 }),
      E({ id: 'g2', name: '零号护卫', x: -16, y: -16, z: -2.5, hp: 170 }),
      E({ id: 'g3', name: '零号护卫', x: -26, y: -16, z: -11, hp: 170 }),
      E({ id: 'g4', name: '零号护卫', x: -17, y: -16, z: -10.5, hp: 170 }),
      E({ id: 'boss', name: '零号 · 黑箱', x: -21.5, y: -16, z: -2.2, hp: 1000, dmg: 14, range: 38, fireEvery: 1.8, acc: 0.52, boss: true }),
    ],
    objectives: [
      {
        type: 'goto', text: '进入反应堆大厅，直面「零号」', x: -21.5, y: -16, z: -6, r: 7,
        onDone: (S) => {
          S.say([
            { who: '沈默 · 零号', text: '夜枭……你比老猫难缠。可惜，黑箱已经接入了整座岛的神经接口。' },
            { who: '老猫 · 广播', text: '夜枭！别听他吹！核心的冷却管在反应堆西侧——打爆它，黑箱就完了！' },
          ]);
        },
      },
      { type: 'kill', text: '击败「零号 · 黑箱」及其护卫（5 人）', ids: ['e1', 'g1', 'g2', 'g3', 'g4', 'boss'] },
      {
        type: 'interact', text: '摧毁黑箱核心（西侧冷却管）', x: -24.4, y: -16, z: -8.8, r: 5, t: 3.2, prompt: '按 F 摧毁黑箱核心',
        onDone: (S) => { S.ending(); },
      },
    ],
    outro: [],
  },
];

/* ══════════════════════════ StorySystem ══════════════════════════ */
export class StorySystem {
  constructor() {
    this.G = null;
    this.active = false;
    this.ch = -1;            // 当前章节索引
    this.def = null;
    this.objIdx = 0;
    this.dialogue = null;    // { lines, i, t }
    this.work = null;        // { t, dur, obj }
    this.enemies = [];       // [{ def, rec, alive }]
    this.beacon = null;
    this.sleepT = 0;         // 章节结束 → 下一章过渡
    this.endingShown = false;
    this.soloDeadT = 0;
    this._lastSafe = null;   // v4.42：最后安全落点（原地复活用）
    this.t = 0; this._hudT = 0; this._hudSig = '';
    this.elHud = null; this.elDlg = null;
    this._pending = [];      // 延迟触发的射击（预警后开火）
  }

  bind(G) {
    this.G = G;
    this.elHud = $('story-hud'); this.elDlg = $('story-dialogue');
    // 3D 路径点光柱
    const g = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 26, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 13; g.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.1, 30), new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; g.add(ring);
    g.visible = false; G.engine.scene.add(g);
    this.beacon = g; this.beaconBeam = beam; this.beaconRing = ring;
  }

  /* ───────────── 存档 ───────────── */
  load() {
    try { return JSON.parse(localStorage.getItem(STORY_SAVE) || 'null') || { unlocked: 0 }; } catch (e) { return { unlocked: 0 }; }
  }
  save(st) { try { localStorage.setItem(STORY_SAVE, JSON.stringify(st)); } catch (e) {} }
  unlocked() { const st = this.load(); return clamp((st.unlocked | 0), 0, CHAPTERS.length); }   // 已解锁章节数（1..6，0 = 未开始）

  /* ───────────── 启停 ───────────── */
  start(chIdx, opts) {
    if (!this.G) return;
    const G = this.G;
    // v4.42：keepPos=true = 章节衔接（不传送）：保留玩家当前位置 / 装备 / 金钱 / 生命，只换章节目标与敌人，自己跑图去下一目标
    const keepPos = !!(opts && opts.keepPos) && !!G.player && !!G.player.alive;
    this.ch = clamp(chIdx | 0, 0, CHAPTERS.length - 1);
    this.active = true; this.endingShown = false; this.sleepT = 0; this.soloDeadT = 0;
    this._clearEnemies(); this.work = null; this.dialogue = null; this._pending.length = 0;
    this.def = CHAPTERS[this.ch]; this.objIdx = 0;
    if (this.elHud) this.elHud.classList.add('on');
    if (this.elDlg) this.elDlg.classList.remove('on');
    const rn = document.getElementById('round-no'); if (rn) rn.textContent = `故事模式 · ${this.def.title}`;   // 顶部回合栏同步当前章节（切章 / 重玩都更新）
    if (!keepPos) {
      // 从主菜单选章开局 / 读档前初始化：在章节起点部署 + 满状态 + 基础装备
      G.player.spawnAt(this.def.spawn.x, this.def.spawn.y, this.def.spawn.z, this.def.spawn.yaw, true);
      G.player.setVital(100, 0, false);
      G.player.setMoney(600);
      G.player.setRole('assault');
      G.player.resetLoadout();
      G.items.inv.add('bandage', 2); G.items.inv.add('medkit', 1);
    } else {
      // 章节衔接：不传送、不换装、不清钱，只补一点消耗品
      G.items.inv.add('bandage', 2); G.items.inv.add('medkit', 1);
      G.hud.notify(`📖 ${this.def.title} · 不传送，请自行跑图前往新目标`, 'info');
    }
    G.police.disable();
    G.hud.banner(`📖 ${this.def.title}`, keepPos ? '章节衔接不传送 · 从当前位置跑图前往新目标' : (this.def.sub || ''), 't', 3.4);
    G.hud.setHint(keepPos
      ? '故事模式：不传送 —— 保留当前位置，跟随金色光柱跑图前往新目标 · 可乘地铁 / 开车 · 阵亡后在原地重新部署'
      : '故事模式：跟随左侧任务目标与金色光柱前进 · 按 F 交互 / 推进对话 · 阵亡后在原地重新部署（不传送）', 8);
    this._spawnChapterEnemies();
    const un = this.unlocked();
    if (this.ch + 1 > un) this.save({ unlocked: this.ch + 1 });
    this.say(this.def.intro);
    this._renderHud(true);
  }

  stop() {
    this.active = false;
    this._clearEnemies(); this.work = null; this.dialogue = null; this._pending.length = 0;
    if (this.beacon) this.beacon.visible = false;
    if (this.elHud) this.elHud.classList.remove('on');
    if (this.elDlg) this.elDlg.classList.remove('on');
    if (this.G && this.G.player && this.G.player.stopLootAnim) this.G.player.stopLootAnim();
  }

  /* ───────────── 敌人 ───────────── */
  _spawnChapterEnemies() {
    for (const e of this.def.enemies || []) if (!e.spawnOn) this._spawnEnemy(e);
  }
  spawnOn(tag) {
    for (const e of this.def.enemies || []) if (e.spawnOn === tag && !this.enemies.find(x => x.def.id === e.id)) this._spawnEnemy(e, true);
  }
  _spawnEnemy(e, fx) {
    const G = this.G;
    const r = G.remote.addDummy('s_' + this.ch + '_' + e.id, e.x, e.z, e.yaw || Math.PI);
    r.dummyHome = [e.x, e.y, e.z, e.yaw || Math.PI];
    r.x = e.x; r.y = e.y; r.z = e.z; r.yaw = e.yaw || Math.PI;
    r.alive = true; r.hp = e.hp; r.maxHp = e.hp; r.armor = 0; r.helmet = 0;
    r.story = true; r.storyId = e.id;
    r.respawnAt = 1e15;
    r.info.name = e.name; r.info.team = 'CT';
    r.weapon = 0;
    r.group.position.set(e.x, e.y, e.z); r.group.rotation.y = e.yaw || Math.PI;
    r.group.scale.setScalar(e.boss ? 1.22 : 1);
    this.enemies.push({ def: e, rec: r, alive: true, cool: 0.8 + Math.random() * 1.2, burst: 0, burstT: 0 });
    if (fx) {
      if (G.effects && G.effects.smokeCloud) G.effects.smokeCloud([e.x, e.y + 0.8, e.z], e.boss ? 2.6 : 1.6, 5);
      if (G.hud) G.hud.notify(`⚠ ${e.name} 出现了！`, 'warn');
      G.sfx && G.sfx.spatial && G.sfx.spatial('land', e.x, e.y + 1, e.z, { vol: 0.9, maxDist: 70 });
    }
  }
  _clearEnemies() {
    for (const en of this.enemies) { try { this.G.remote.remove(en.rec.id); } catch (e) {} }
    this.enemies = [];
  }
  _aliveOf(ids) { return this.enemies.filter(en => en.alive && (!ids || ids.includes(en.def.id))); }

  // main → G.remote.onKilled 中调用：处理故事敌人阵亡（返回 true = 不交给通缉逻辑）
  onKilled(r) {
    if (!r || !r.story) return false;
    const en = this.enemies.find(x => x.rec === r || x.def.id === r.storyId);
    r.respawnAt = 1e15;                    // 不复活
    if (en && en.alive) {
      en.alive = false;
      this.G.hud.notify(`击杀 ${en.def.name}${en.def.boss ? '（首领）' : ''}`, 'kill');
      this.G.player.earnMoney && this.G.player.earnMoney(en.def.boss ? 600 : 120);
      this.G.sfx && this.G.sfx.play('kill', { vol: 0.7 });
    }
    return true;
  }

  onPlayerDead() { this.soloDeadT = 0; if (this.work) { this.work = null; this.G.player.stopLootAnim && this.G.player.stopLootAnim(); } }

  /* ───────────── 对话 ───────────── */
  say(lines) {
    if (!lines || !lines.length) return;
    this.dialogue = { lines: lines.slice(), i: 0, t: 0, auto: 0 };
    this._renderDialogue();
  }
  _dialogueAdvance() {
    const d = this.dialogue; if (!d) return;
    d.i++; d.t = 0;
    if (d.i >= d.lines.length) { this.dialogue = null; if (this.elDlg) this.elDlg.classList.remove('on'); this._afterDialogue(); return; }
    this._renderDialogue();
  }
  _renderDialogue() {
    if (!this.elDlg) return;
    const d = this.dialogue;
    if (!d) { this.elDlg.classList.remove('on'); return; }
    const ln = d.lines[d.i];
    const isNarr = !ln.who || ln.who.startsWith('老猫 · 录音') || ln.who.startsWith('老猫 · 便签');
    this.elDlg.innerHTML = `<div class="sp-who">${ln.who || ''}</div><div class="sp-text">${ln.text}</div>
      <div class="sp-foot"><span>${d.i + 1}/${d.lines.length}</span><span>按 F / 空格 继续 ▸</span></div>`;
    this.elDlg.classList.add('on'); this.elDlg.classList.toggle('narr', isNarr);
    if (this.G && this.G.sfx) this.G.sfx.play('click', { vol: 0.35 });
  }
  _afterDialogue() {
    if (this.sleepT > 0) { this.sleepT = Math.min(this.sleepT, 0.6); }
  }

  /* ───────────── 任务进度 ───────────── */
  curObj() { return this.def && this.objIdx < this.def.objectives.length ? this.def.objectives[this.objIdx] : null; }
  _completeObj() {
    const o = this.curObj(); if (!o) return;
    this.objIdx++;
    this.work = null;
    if (this.G.player.stopLootAnim) this.G.player.stopLootAnim();
    this.G.sfx && this.G.sfx.play('beep', { vol: 0.55 });
    if (o.onDone) { try { o.onDone(this); } catch (e) { console.error(e); } }
    const nx = this.curObj();
    if (!nx) { this._chapterDone(); return; }
    this.G.hud && this.G.hud.notify(`任务更新：${nx.text}`, 'info');
    this._renderHud(true);
  }

  _chapterDone() {
    const G = this.G;
    G.hud.banner(`✅ ${this.def.title} · 完成`, '章节完成 · 奖励 +$400', 't', 3.2);
    G.sfx && G.sfx.play('win', { vol: 0.7 });
    G.player.earnMoney && G.player.earnMoney(400);
    const un = this.unlocked();
    if (this.ch + 1 >= un) this.save({ unlocked: Math.min(CHAPTERS.length, this.ch + 1) });
    const outro = this.def.outro || [];
    if (outro.length) { this.say(outro); this.sleepT = 1.2; this._wantNext = true; }
    else { this._wantNext = true; this.sleepT = 0.2; }
    this._renderHud(true);
  }

  ending() {
    if (this.endingShown) return;
    this.endingShown = true;
    const G = this.G;
    this.save({ unlocked: CHAPTERS.length });
    G.hud.banner('🏆 《黑箱档案》 · 通关', '感谢游玩 CS3D 故事模式 · 你救出了老猫，摧毁了黑箱核心', 't', 6.0);
    G.sfx && G.sfx.play('win', { vol: 0.9 });
    this.say([
      { who: '沈默 · 零号', text: '「……你以为砸了核心就赢了吗？黑箱……早就不只在这一座岛上了……」' },
      { who: '夜枭', text: '声音停了。反应堆的光，正在熄灭。' },
      { who: '老猫', text: '咳咳……夜枭？我就知道你会来。样本库里关了我三天，腿都坐麻了。' },
      { who: '夜枭', text: '你欠我一顿饭。北辰，目标已救出，黑箱核心已摧毁。' },
      { who: '北辰 · 指挥官', text: '干得漂亮，夜枭。黑曜资本的名单，下一个就轮到他们了。——《黑箱档案》· 完' },
    ]);
    // 通关后：稍后淡出任务面板（玩家可自由探索 / 回主菜单）
    this.sleepT = 4.0; this._finishAfterDialogue = true;
  }

  /* ───────────── 交互（F） ───────────── */
  promptText() {
    if (!this.active) return '';
    if (this.dialogue) return '按 F / 空格 推进对话';
    if (this.work) return '';
    const o = this.curObj();
    if (o && o.type === 'interact' && this._near(o)) return o.prompt || '按 F 交互';
    return '';
  }
  _near(o) {
    const p = this.G.player;
    return Math.hypot(p.pos.x - o.x, p.pos.z - o.z) <= (o.r || 6) && Math.abs(p.pos.y - (o.y || 0)) <= 4.2;
  }
  interact() {
    if (!this.active) return false;
    if (this.dialogue) { this._dialogueAdvance(); return true; }
    if (this.work) return true;
    const o = this.curObj();
    if (o && o.type === 'interact' && this._near(o)) {
      this.work = { t: 0, dur: o.t || 1.8, obj: o };
      if (this.G.player.startLootAnim) this.G.player.startLootAnim('search', (o.t || 1.8) + 0.1);
      this.G.sfx && this.G.sfx.play('click', { vol: 0.6 });
      return true;
    }
    return false;
  }

  give(itemId, n, label) {
    this.G.items.inv.add(itemId, n);
    this.G.hud.notify(`获得「${label || itemId}」×${n}`, 'kill');
    this.G.sfx && this.G.sfx.play('buy', { vol: 0.7 });
  }

  /* ───────────── 敌人开火 ───────────── */
  _enemyFire(en) {
    const G = this.G, p = G.player, e = en.def;
    if (!p.alive) return;
    const mp = [en.rec.x, en.rec.y + 1.35 * (e.boss ? 1.2 : 1), en.rec.z];
    if (G.effects && G.effects.muzzleFlash) G.effects.muzzleFlash(mp, null, { size: e.boss ? 0.6 : 0.36, light: 9 });
    if (G.sfx && G.sfx.spatial) G.sfx.spatial(e.boss ? 'sniper' : (e.id % 2 ? 'rifle' : 'smg'), mp[0], mp[1], mp[2], { vol: 0.9, maxDist: 90 });
    if (Math.random() < e.acc) {
      const p2 = G.player;
      if (!p2.alive) return;
      let dmg = e.dmg * (0.85 + Math.random() * 0.3);
      if (p2.armor > 0) { const ab = Math.min(p2.armor, dmg * 0.5); p2.armor = Math.max(0, p2.armor - ab); dmg -= ab; }
      dmg = Math.max(1, dmg);
      p2.hp = Math.max(0, p2.hp - dmg);
      G.hud.setVital(p2.hp, p2.armor, p2.helmet);
      G.hud.hurt(dmg, e.x, e.z, false);
      G.sfx && G.sfx.play('hit', { vol: 0.6 });
      if (p2.hp <= 0) p2.die(e.name, e.boss ? 'ak47' : 'mp5', false);
    } else if (G.effects && G.effects.tracer) {
      try { G.effects.tracer(mp, [p.pos.x + (Math.random() - 0.5), p.pos.y + 1.4, p.pos.z + (Math.random() - 0.5)]); } catch (err) {}
    }
  }

  /* ───────────── 每帧 ───────────── */
  update(dt) {
    if (!this.active) return;
    const G = this.G, p = G.player; this.t += dt;
    // 对话自动推进（长句 6~9 秒）
    if (this.dialogue) {
      this.dialogue.t += dt;
      if (this.dialogue.t > 7.5 + (this.dialogue.lines[this.dialogue.i].text.length * 0.08)) this._dialogueAdvance();
    }
    // 章节过渡（outro 对话播完 → 下一章 / 通关）
    if (this._wantNext) {
      if (!this.dialogue) {
        this.sleepT -= dt;
        if (this.sleepT <= 0) {
          this._wantNext = false;
          if (this.ch + 1 < CHAPTERS.length) this.start(this.ch + 1, { keepPos: true });
          else this.stop();
        }
      }
      return;
    }
    if (this._finishAfterDialogue) {
      if (!this.dialogue) { this.sleepT -= dt; if (this.sleepT <= 0) { this._finishAfterDialogue = false; if (G.hud) G.hud.setHint('《黑箱档案》已通关 · 可回主菜单重玩任意章节，或继续在霓虹城自由探索', 10); } }
      return;
    }
    // 阵亡 → 2.4 秒后在最后安全落点原地重新部署（v4.42：不传送回章节起点；只有坠落虚空才兜底回章节起点）
    if (!p.alive) {
      this.soloDeadT += dt;
      if (this.soloDeadT > 2.4) {
        this.soloDeadT = 0;
        const s = this._lastSafe;
        let rx = this.def.spawn.x, ry = this.def.spawn.y, rz = this.def.spawn.z, ryaw = this.def.spawn.yaw, inPlace = false;
        if (s && isFinite(s.x) && isFinite(s.z) && s.y > -30) { rx = s.x; ry = s.y; rz = s.z; ryaw = s.yaw || 0; inPlace = true; }
        p.spawnAt(rx, ry, rz, ryaw, false, true);
        p.setVital(100, Math.max(p.armor, 0), p.helmet);
        this._lastSafe = null;
        G.hud.notify(inPlace ? '已在原地重新部署（不传送）' : '已重新部署', 'info');
      }
      return;
    }
    // 记录「最后安全落点」：存活且贴地时更新（用于原地复活 / 防坠落兜底）
    if (p.onGround && p.pos.y > -30 && !p.inVehicle) this._lastSafe = { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw };
    // 交互进度
    if (this.work) {
      const w = this.work; w.t += dt;
      const o = w.obj;
      if (!this._near(o)) { this.work = null; p.stopLootAnim && p.stopLootAnim(); G.hud.notify('已中断', 'warn'); }
      else if (w.t >= w.dur) { this.work = null; p.stopLootAnim && p.stopLootAnim(); this._completeObj(); return; }
    }
    // 当前目标检查
    const o = this.curObj();
    if (o && !this.work) {
      if (o.type === 'goto' && this._near(o)) { this._completeObj(); return; }
      if (o.type === 'kill' && this._aliveOf(o.ids).length === 0) { this._completeObj(); return; }
    }
    // 敌人 AI：冷却 → 预警 → 开火（首领三连发）
    for (const en of this.enemies) {
      if (!en.alive || !en.rec.alive) continue;
      const e = en.def, rec = en.rec;
      if (rec.hitFlash > 0) rec.hitFlash -= dt;
      const dx = p.pos.x - rec.x, dz = p.pos.z - rec.z, d = Math.hypot(dx, dz);
      const dy = Math.abs(p.pos.y - rec.y);
      if (d > e.range || dy > 3.0) { en.cool = Math.max(en.cool, 0.5); en.burst = 0; continue; }
      // 面向玩家
      const targetYaw = Math.atan2(-dx, -dz);
      let dyaw = targetYaw - rec.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      rec.yaw += clamp(dyaw, -3.5 * dt, 3.5 * dt);
      if (en.burst > 0) {
        en.burstT -= dt;
        if (en.burstT <= 0) { en.burst--; en.burstT = 0.14; this._enemyFire(en); }
        continue;
      }
      en.cool -= dt;
      if (en.cool <= 0) {
        en.cool = e.fireEvery * (0.8 + Math.random() * 0.5);
        if (e.boss) en.burst = 3;
        this._enemyFire(en);
      }
    }
    // 路径点光柱
    let wp = null;
    const o2 = this.curObj();
    if (o2) {
      if (o2.type === 'goto' || o2.type === 'interact') wp = { x: o2.x, y: o2.y || 0, z: o2.z };
      else if (o2.type === 'kill') { const a = this._aliveOf(o2.ids)[0]; if (a) wp = { x: a.rec.x, y: a.rec.y, z: a.rec.z }; }
    }
    if (this.beacon) {
      if (wp) {
        this.beacon.visible = true; this.beacon.position.set(wp.x, wp.y, wp.z);
        this.beaconBeam.material.opacity = 0.16 + 0.08 * (0.5 + 0.5 * Math.sin(this.t * 2.6));
        this.beaconRing.scale.setScalar(1 + 0.1 * Math.sin(this.t * 3));
      } else this.beacon.visible = false;
    }
    // 面板刷新
    this._hudT -= dt;
    if (this._hudT <= 0) { this._hudT = 0.2; this._renderHud(); }
  }

  // 雷达用：当前路径点（没有则 null）
  waypoint() {
    const o = this.curObj(); if (!o) return null;
    if (o.type === 'goto' || o.type === 'interact') return { x: o.x, z: o.z, y: o.y || 0 };
    if (o.type === 'kill') { const a = this._aliveOf(o.ids)[0]; if (a) return { x: a.rec.x, z: a.rec.z, y: a.rec.y }; }
    return null;
  }

  /* ───────────── 任务面板 ───────────── */
  _renderHud(force) {
    if (!this.elHud) return;
    const p = this.G.player, o = this.curObj();
    let dist = '';
    if (o) {
      let tx = o.x, ty = o.y || 0, tz = o.z;
      if (o.type === 'kill') { const a = this._aliveOf(o.ids)[0]; if (a) { tx = a.rec.x; ty = a.rec.y; tz = a.rec.z; } }
      const d = Math.hypot(p.pos.x - tx, p.pos.z - tz), dy = p.pos.y - ty;
      dist = d < 2.5 && Math.abs(dy) < 3 ? '● 已到达' : `◈ ${d.toFixed(0)}m${dy < -4 ? ' · 在下方' : dy > 4 ? ' · 在上方' : ''}`;
    }
    const sig = this.ch + '|' + this.objIdx + '|' + this.enemies.filter(e => e.alive).length + '|' + dist + '|' + (this.work ? (this.work.t / this.work.dur).toFixed(1) : '');
    if (!force && sig === this._hudSig) return;
    this._hudSig = sig;
    const rows = this.def.objectives.map((ob, i) => {
      const st = i < this.objIdx ? 'done' : i === this.objIdx ? 'cur' : 'todo';
      return `<li class="${st}"><i>${st === 'done' ? '✓' : st === 'cur' ? '▸' : '○'}</i><span>${ob.text}</span></li>`;
    }).join('');
    const wb = this.work ? `<div class="sp-prog"><i style="width:${Math.min(100, (this.work.t / this.work.dur) * 100).toFixed(0)}%"></i></div>` : '';
    this.elHud.innerHTML = `<div class="sp-head"><span class="sp-tag">📖 故事模式</span><b>${this.def.title}</b><span class="sp-sub">${this.def.sub || ''}</span></div>
      <ul class="sp-objs">${rows}</ul>
      <div class="sp-foot2"><span class="sp-dist">${dist}</span><span class="sp-ch">${this.ch + 1}/${CHAPTERS.length} 章</span></div>${wb}`;
  }
}