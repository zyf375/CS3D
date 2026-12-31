/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v4.18 · quest.js —— 《潮汐之钥》剧情战役（StorySystem 续作 · 类银河恶魔城）
 *  · 续《黑箱档案》结局：跨过星港跨海大桥 → 雾隐岛 → 潮汐修道院 → 断桥试炼 → 竞技场 → 深渊之门
 *  · 能力门控（Hollow Knight 式）：『鸦羽』二段跳（空格×2）/ 『影步』冲刺（E）—— 解锁后跨章节持久
 *  · 细胞回廊（Dead Cells 式 Roguelite）：试炼竞技场 8 波随机敌人 + 每波增益 + 阵亡保留「细胞」永久强化
 *  · 隐藏剧情：5 片「黑箱碎片」→ 深渊之门解封 → 隐藏 BOSS「无面者」→ 真结局
 *  · 进度存 localStorage（cs3d_tide_v418），主菜单可选章节 / 隐藏章节（？？？）
 * ═══════════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { PLACES, BRIDGE } from './bridge.js';

export const QUEST_SAVE = 'cs3d_tide_v418';
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const E = (o) => Object.assign({ hp: 150, dmg: 9, range: 30, fireEvery: 2.0, acc: 0.45, boss: false, yaw: Math.PI }, o);

/* ─────────────── 黑箱碎片（隐藏收集品 ×5） ─────────────── */
export const FRAGS = [
  { id: 'f1', name: '黑箱碎片·一', x: PLACES.abbeyRoof.x - 9, y: 3.4 + 0.9, z: PLACES.abbeyRoof.z, hint: '潮汐修道院屋顶西端（二段跳上台）' },
  { id: 'f2', name: '黑箱碎片·二', x: PLACES.gapB.x, y: 8.9, z: PLACES.gapB.z + 2, hint: '断桥试炼对岸（影步冲刺越过缺口）' },
  { id: 'f3', name: '黑箱碎片·三', x: PLACES.star.x, y: 8.9, z: PLACES.star.z + 1.5, hint: '观星台顶' },
  { id: 'f4', name: '黑箱碎片·四', x: PLACES.townPier.x - 2, y: 0.95, z: -276, hint: '忘川镇渔港栈桥尽头' },
  { id: 'f5', name: '黑箱碎片·五', x: BRIDGE.towers[0], y: 9.1, z: BRIDGE.z + 7.2, hint: '一号桥塔下的桥面护栏边' },
];

/* ─────────────── 章节数据（12 ~ 18 章） ─────────────── */
export const TIDE_CHAPTERS = [
  /* 第十二章 */
  {
    n: 12, title: '第十二章 · 跨海大桥', sub: 'STAR HARBOR BRIDGE · 01:20 · 东岬灯塔',
    spawn: { x: 622, y: 0, z: BRIDGE.z, yaw: -Math.PI / 2 },
    intro: [
      { who: '北辰 · 指挥官', text: '黑箱核心毁了，可它的信号还在往外发——指向东海上一座不在任何海图上的岛。' },
      { who: '北辰 · 指挥官', text: '岛的名字，老猫的档案里只出现过一次：「雾隐岛」。' },
      { who: '夜枭', text: '所以黑曜在星港跨海大桥上设了封锁线。……他们不想让人过去，还是不想让里面的东西出来？' },
      { who: '北辰 · 指挥官', text: '两个都未必。桥头有检查站，桥面有封锁队。夜枭，过桥。' },
    ],
    enemies: [
      E({ id: 'b1', name: '黑曜封锁队员', x: 742, y: BRIDGE.yTop, z: BRIDGE.z - 3, hp: 150 }),
      E({ id: 'b2', name: '黑曜封锁队员', x: 748, y: BRIDGE.yTop, z: BRIDGE.z + 4, hp: 150 }),
      E({ id: 'b3', name: '黑曜封锁队员', x: 790, y: BRIDGE.yTop, z: BRIDGE.z, hp: 160 }),
    ],
    objectives: [
      { type: 'goto', text: '走上星港跨海大桥（引桥 → 上桥坡道）', x: 668, y: 0, z: BRIDGE.z, r: 7 },
      { type: 'kill', text: '击破桥面封锁线（3 人）', ids: ['b1', 'b2', 'b3'] },
      {
        type: 'interact', text: '在桥中点破解封锁闸门终端', x: PLACES.bridgeMid.x, y: BRIDGE.yTop, z: BRIDGE.z, r: 6, t: 2.2, prompt: '按 F 破解封锁闸门',
        onDone: (S) => {
          S.say([
            { who: '夜枭', text: '闸门弹开了。桥中间没人守——他们都退到岛上了。' },
            { who: '北辰 · 指挥官', text: '……桥那头的雾里有灯。夜枭，那座岛在等人。' },
          ]);
        },
      },
      { type: 'goto', text: '过桥，抵达雾隐岛检查站', x: PLACES.gate.x, y: 0, z: PLACES.gate.z, r: 7 },
    ],
    outro: [
      { who: '北辰 · 指挥官', text: '雾隐岛。三十年前的地震把它从海图上抹掉了，可岛上一直有人住。' },
      { who: '北辰 · 指挥官', text: '去忘川镇。那里的人，认识「潮汐之钥」。' },
    ],
  },
  /* 第十三章 */
  {
    n: 13, title: '第十三章 · 忘川镇', sub: 'FOGHOLD · 忘川镇 · 潮汐修道院',
    spawn: { x: PLACES.gate.x, y: 0, z: PLACES.gate.z, yaw: Math.PI },
    intro: [
      { who: '夜枭', text: '雾。咸的。……这岛上的空气是活的？' },
      { who: '北辰 · 指挥官', text: '镇子在岛的西边。镇上的人大多搬走了，留下的都守着一座修道院。' },
      { who: '北辰 · 指挥官', text: '修道院前的石碑传说刻着「鸦羽」的铭文——爬上高墙的办法。' },
    ],
    enemies: [
      E({ id: 't1', name: '黑曜肃清者', x: PLACES.town.x - 6, y: 0, z: PLACES.town.z + 6, hp: 170 }),
      E({ id: 't2', name: '黑曜肃清者', x: PLACES.town.x + 14, y: 0, z: PLACES.town.z + 2, hp: 170 }),
    ],
    objectives: [
      { type: 'goto', text: '穿过忘川镇，抵达潮汐修道院正门前', x: PLACES.abbey.x, y: 0, z: PLACES.abbey.z + 16, r: 8 },
      {
        type: 'interact', text: '触摸修道院前的「鸦羽之碑」', x: PLACES.abbeyStep.x, y: 0, z: PLACES.abbeyStep.z + 2, r: 6, t: 2.0, prompt: '按 F 触摸石碑',
        onDone: (S) => {
          S.unlock('dbl');
          S.say([
            { who: '鸦羽之碑', text: '「……向羽者，不怜落。空中再呼，便得第二息。」' },
            { who: '夜枭', text: '……腿上有风。再跳一次试试。（空格 ×2 = 二段跳）' },
          ]);
        },
      },
    ],
    outro: [
      { who: '北辰 · 指挥官', text: '二段跳到手了。修道院前那级 1.7 米的石阶，现在你能上去了。' },
      { who: '北辰 · 指挥官', text: '屋顶的祭坛上供着「潮汐之钥·上」。修道院后面还有一扇地宫门。' },
    ],
  },
  /* 第十四章 */
  {
    n: 14, title: '第十四章 · 潮汐修道院', sub: 'TIDE ABBEY · 屋顶祭坛 / 地宫',
    spawn: { x: PLACES.abbey.x, y: 0, z: PLACES.abbeyStep.z + 5, yaw: 0 },
    intro: [
      { who: '夜枭', text: '石阶有 1.7 米高。单跳上不去——二段跳（空格，空中再按空格）。' },
    ],
    enemies: [
      E({ id: 'a1', name: '修道院守卫', x: PLACES.abbey.x - 6, y: 3.4, z: PLACES.abbey.z + 4, hp: 170 }),
      E({ id: 'a2', name: '修道院守卫', x: PLACES.abbey.x + 6, y: 3.4, z: PLACES.abbey.z - 3, hp: 170 }),
      E({ id: 'c1', name: '地宫守卫', x: PLACES.abbeyCrypt.x - 3, y: 0, z: PLACES.abbeyCrypt.z - 2, hp: 180, spawnOn: 'crypt' }),
      E({ id: 'c2', name: '地宫守卫', x: PLACES.abbeyCrypt.x + 3.5, y: 0, z: PLACES.abbeyCrypt.z - 3, hp: 180, spawnOn: 'crypt' }),
    ],
    objectives: [
      { type: 'goto', text: '二段跳上 1.7m 石阶（空格 ×2）', x: PLACES.abbeyStep.x, y: 1.7, z: PLACES.abbeyStep.z, r: 3.2 },
      {
        type: 'interact', text: '登上修道院屋顶，在祭坛取得「潮汐之钥 · 上」', x: PLACES.abbey.x, y: 3.4, z: PLACES.abbey.z - 2, r: 5, t: 2.2, prompt: '按 F 取下潮汐之钥 · 上',
        onDone: (S) => {
          S.give('tide_upper', 1, '潮汐之钥 · 上');
          S.say([
            { who: '夜枭', text: '一枚半圆形的铜钥，边缘刻着潮纹。……很沉。' },
            { who: '北辰 · 指挥官', text: '还有下半枚。它藏在修道院后面的地宫——档案里说，那里是「影步」的起点。' },
          ]);
        },
      },
      {
        type: 'goto', text: '绕到修道院后侧，进入地宫入口', x: PLACES.abbeyCrypt.x, y: 0, z: PLACES.abbeyCrypt.z + 2, r: 4.5,
        onDone: (S) => { S.spawnOn('crypt'); S.say([{ who: '夜枭', text: '……里面有人。不，是「曾经是人」的东西。' }]); },
      },
      { type: 'kill', text: '清理地宫守卫（2 人）', ids: ['c1', 'c2'] },
      {
        type: 'interact', text: '在地宫尽头的石台取得「影步」铭文', x: PLACES.abbeyCrypt.x, y: 0, z: PLACES.abbeyCrypt.z - 6, r: 5, t: 2.2, prompt: '按 F 触摸影步铭文',
        onDone: (S) => {
          S.unlock('dash');
          S.say([
            { who: '影步铭文', text: '「……一息之间，影过九丈。断者，非桥，是心。」' },
            { who: '夜枭', text: '按 E 可以向前突进一段距离，还有短暂无敌。' },
          ]);
        },
      },
    ],
    outro: [
      { who: '北辰 · 指挥官', text: '「影步」到手。岛上东南有座断桥——九个单位的缺口，只有影步能渡。' },
      { who: '北辰 · 指挥官', text: '对岸的观星台上，应该就是「潮汐之钥 · 下」。' },
    ],
  },
  /* 第十五章 */
  {
    n: 15, title: '第十五章 · 断桥试炼', sub: 'THE BROKEN SPAN · 影步 · 观星台',
    spawn: { x: 1325, y: 0, z: -305, yaw: 0 },
    intro: [
      { who: '夜枭', text: '这坡道上去就是起跳台。对面有九个单位的缺口——跑跳加影步（空格 + E）。' },
    ],
    enemies: [
      E({ id: 'g1', name: '观星台哨兵', x: PLACES.star.x - 3, y: 8, z: PLACES.star.z - 3, hp: 190, spawnOn: 'star' }),
      E({ id: 'g2', name: '观星台哨兵', x: PLACES.star.x + 3, y: 8, z: PLACES.star.z + 2, hp: 190, spawnOn: 'star' }),
    ],
    objectives: [
      { type: 'goto', text: '沿坡道上到断桥起跳台', x: PLACES.gapA.x, y: 8, z: PLACES.gapA.z, r: 4 },
      {
        type: 'goto', text: '用「影步」（E）冲刺越过 9m 断口，落到对岸', x: PLACES.gapB.x, y: 8, z: PLACES.gapB.z, r: 4,
        onDone: (S) => { S.give('tide_lower', 1, '潮汐之钥 · 下'); S.say([{ who: '夜枭', text: '过来了。缺口对面的平台边缘刻着：『渡者，得钥之半』。' }]); },
      },
      {
        type: 'goto', text: '前往观星台顶（在断桥北侧）', x: PLACES.star.x, y: 8, z: PLACES.star.z, r: 4.5,
        onDone: (S) => { S.spawnOn('star'); S.say([{ who: '北辰 · 指挥官', text: '观星台上有人守着——干掉他们，合上两半钥匙。' }]); },
      },
      { type: 'kill', text: '击倒观星台哨兵（2 人）', ids: ['g1', 'g2'] },
    ],
    outro: [
      { who: '夜枭', text: '两半钥匙合在一起了。钥柄上浮出一行字：「潮汐之眼 · 试炼竞技场」。' },
      { who: '北辰 · 指挥官', text: '岛上那座圆形古竞技场，就是「潮汐之眼」。……它不欢迎生者。' },
    ],
  },
  /* 第十六章 */
  {
    n: 16, title: '第十六章 · 试炼竞技场', sub: 'TRIAL ARENA · 潮汐巨像',
    spawn: { x: PLACES.arenaGate.x, y: 0, z: PLACES.arenaGate.z, yaw: Math.PI },
    intro: [
      { who: '北辰 · 指挥官', text: '把钥匙插进竞技场中央的锁孔。守它的东西，叫「潮汐巨像」。' },
      { who: '夜枭', text: '……它会动吗？' },
      { who: '北辰 · 指挥官', text: '会。而且比黑箱的任何东西都老。' },
    ],
    enemies: [
      E({ id: 'boss', name: '潮汐巨像', x: PLACES.arena.x, y: 0, z: PLACES.arena.z - 10, hp: 1600, dmg: 15, range: 42, fireEvery: 1.5, acc: 0.55, boss: true, spawnOn: 'arena' }),
      E({ id: 's1', name: '石像守卫', x: PLACES.arena.x - 11, y: 0, z: PLACES.arena.z - 4, hp: 220, spawnOn: 'arena' }),
      E({ id: 's2', name: '石像守卫', x: PLACES.arena.x + 11, y: 0, z: PLACES.arena.z - 4, hp: 220, spawnOn: 'arena' }),
    ],
    objectives: [
      {
        type: 'goto', text: '走进试炼竞技场中央，插入钥匙', x: PLACES.arena.x, y: 0, z: PLACES.arena.z, r: 8,
        onDone: (S) => {
          S.spawnOn('arena');
          S.say([
            { who: '？？？', text: '「……钥……在等。四百年，我们一直在等。」' },
            { who: '北辰 · 指挥官', text: '地面裂开了——是「潮汐巨像」！把它打碎！' },
          ]);
        },
      },
      { type: 'kill', text: '击败「潮汐巨像」与石像守卫', ids: ['boss', 's1', 's2'] },
    ],
    outro: [
      { who: '夜枭', text: '巨像的胸腔里……是最后一片钥匙齿。上面刻着一扇门的坐标。' },
      { who: '北辰 · 指挥官', text: '「深渊之门」，在雾隐岛南岸的崖下。门后面，是这座岛真正的秘密。' },
    ],
  },
  /* 第十七章 · 终章 */
  {
    n: 17, title: '第十七章 · 深渊之门', sub: 'THE ABYSS GATE · 守门人 · 柯尔',
    spawn: { x: 1180, y: 0, z: -188, yaw: 0 },
    intro: [
      { who: '北辰 · 指挥官', text: '门的后面，是封印「黑箱」的东西。黑曜把它挖出来搬去了霓虹城——结果「箱子」跑出来了。' },
      { who: '夜枭', text: '那守门的又是谁？' },
      { who: '北辰 · 指挥官', text: '……柯尔。雾隐岛最后一个灯塔看守人。三十年前，他选择留下。' },
    ],
    enemies: [
      E({ id: 'boss', name: '守门人 · 柯尔', x: PLACES.abyss.x, y: 0, z: PLACES.abyss.z - 6, hp: 1800, dmg: 16, range: 40, fireEvery: 1.45, acc: 0.56, boss: true, spawnOn: 'door' }),
      E({ id: 'k1', name: '深渊侍从', x: PLACES.abyss.x - 8, y: 0, z: PLACES.abyss.z - 4, hp: 230, spawnOn: 'door' }),
      E({ id: 'k2', name: '深渊侍从', x: PLACES.abyss.x + 8, y: 0, z: PLACES.abyss.z - 4, hp: 230, spawnOn: 'door' }),
    ],
    objectives: [
      {
        type: 'goto', text: '走到深渊之门前', x: PLACES.abyss.x, y: 0, z: PLACES.abyss.z - 3, r: 6,
        onDone: (S) => {
          S.spawnOn('door');
          S.say([
            { who: '柯尔 · 守门人', text: '「……你不是黑曜的人。你身上的血，是他们洗不掉的。」' },
            { who: '夜枭', text: '我不为谁。门后面是什么？' },
            { who: '柯尔 · 守门人', text: '「门后面，是你们打开的东西。想进去，先把命留下。」' },
          ]);
        },
      },
      { type: 'kill', text: '击败守门人柯尔与深渊侍从', ids: ['boss', 'k1', 'k2'] },
      {
        type: 'interact', text: '推开深渊之门，看向门后', x: PLACES.abyss.x, y: 0, z: PLACES.abyss.z - 1, r: 5.5, t: 3.0, prompt: '按 F 推开深渊之门',
        onDone: (S) => { S.ending(); },
      },
    ],
    outro: [],
  },
  /* 隐藏章节（需集齐 5 片黑箱碎片） */
  {
    n: 18, hidden: true, title: '？？？ · 无面者', sub: 'THE FACELESS · 真结局 · 隐藏剧情',
    spawn: { x: 1180, y: 0, z: -188, yaw: 0 },
    intro: [
      { who: '夜枭', text: '五片黑箱碎片在手里发烫……它们在指向门后的什么地方。' },
      { who: '？？？', text: '「……你带着箱子来找我。……那你知道箱子里装的是什么吗？」' },
      { who: '夜枭', text: '……不是「神经信号」。是「一个人的名字」。' },
      { who: '？？？', text: '「答对了。……我叫什么名字，夜枭？」' },
    ],
    enemies: [
      E({ id: 'boss', name: '无面者', x: PLACES.abyss.x, y: 0, z: PLACES.abyss.z - 8, hp: 2600, dmg: 17, range: 44, fireEvery: 1.3, acc: 0.6, boss: true, spawnOn: 'door' }),
      E({ id: 'n1', name: '无名之影', x: PLACES.abyss.x - 9, y: 0, z: PLACES.abyss.z - 5, hp: 260, spawnOn: 'door' }),
      E({ id: 'n2', name: '无名之影', x: PLACES.abyss.x + 9, y: 0, z: PLACES.abyss.z - 5, hp: 260, spawnOn: 'door' }),
    ],
    objectives: [
      {
        type: 'goto', text: '带着五片黑箱碎片，走到深渊之门前', x: PLACES.abyss.x, y: 0, z: PLACES.abyss.z - 3, r: 6,
        onDone: (S) => { S.spawnOn('door'); S.say([{ who: '无面者', text: '「那就把名字还给我吧。」' }]); },
      },
      { type: 'kill', text: '击败隐藏首领「无面者」', ids: ['boss', 'n1', 'n2'] },
      {
        type: 'interact', text: '拾起无面者留下的面具', x: PLACES.abyss.x, y: 0, z: PLACES.abyss.z - 2, r: 5.5, t: 2.6, prompt: '按 F 拾起面具',
        onDone: (S) => { S.trueEnding(); },
      },
    ],
    outro: [],
  },
];

/* 细胞回廊（Roguelite）永久强化表（每 10 细胞一档） */
const CELL_TIERS = [
  { k: 'cd', name: '影步冷却 -0.08s / 档', max: 6, step: 0.08 },
  { k: 'hp', name: '回廊最大生命 +10 / 档（进入时额外护甲 +5）', max: 6, step: 1 },
  { k: 'pw', name: '回廊伤害 +8% / 档', max: 6, step: 0.08 },
];
const CELL_BOONS = [
  { id: 'medkit', t: '急救包 ×2', fn: (S) => { S.G.items.inv.add('medkit', 2); } },
  { id: 'bandage', t: '绷带 ×3', fn: (S) => { S.G.items.inv.add('bandage', 3); } },
  { id: 'armor', t: '潮汐护甲 +45', fn: (S) => { S.G.player.armor = (S.G.player.armor || 0) + 45; S.G.hud.setVital(S.G.player.hp, S.G.player.armor, S.G.player.helmet); } },
  { id: 'nade', t: '手雷 +2（高爆）', fn: (S) => { S.G.player.loadout.grenades.he = (S.G.player.loadout.grenades.he || 0) + 2; S.G.hud.setGrenades(S.G.player.loadout.grenades, S.G.player.current); } },
  { id: 'dash', t: '影步冷却 -0.25s（本次回廊）', fn: (S) => { S.G.player.abCdCut = (S.G.player.abCdCut || 0) + 0.25; } },
  { id: 'heal', t: '潮汐回响：回满生命', fn: (S) => { S.G.player.setVital(100, S.G.player.armor, S.G.player.helmet, true); } },
];

/* ══════════════════════════ QuestSystem ══════════════════════════ */
export class QuestSystem {
  constructor() {
    this.G = null; this.active = false; this.ch = -1; this.def = null; this.objIdx = 0;
    this.dialogue = null; this.work = null; this.enemies = []; this.beacon = null;
    this.sleepT = 0; this.soloDeadT = 0; this.endingShown = false; this._wantNext = false;
    this.t = 0; this._hudT = 0; this._hudSig = ''; this.elHud = null; this.elDlg = null;
    this.fragMeshes = []; this.cellsMode = false; this.cellsRun = null; this.cellsWaves = 8;
    this._cellsT = 0; this._cellsMsgT = 0; this._fragT = 0;
  }

  /* ───────────────────────── 存档 ───────────────────────── */
  load() {
    let st = null; try { st = JSON.parse(localStorage.getItem(QUEST_SAVE) || 'null'); } catch (e) {}
    st = st || {};
    return {
      unlocked: clamp(st.unlocked | 0, 0, 18),
      abil: { dbl: !!st.abil?.dbl, dash: !!st.abil?.dash },
      frags: Array.isArray(st.frags) ? st.frags : [],
      hermit: !!st.hermit, normalEnd: !!st.normalEnd, trueEnd: !!st.trueEnd,
      cells: Object.assign({ bank: 0, best: 0, runs: 0, cd: 0, hp: 0, pw: 0 }, st.cells || {}),
    };
  }
  save(st) { try { localStorage.setItem(QUEST_SAVE, JSON.stringify(st)); } catch (e) {} }
  patch(fn) { const st = this.load(); fn(st); this.save(st); return st; }
  unlocked() { return this.load().unlocked; }
  hasFrags() { return this.load().frags.length >= FRAGS.length; }
  hiddenUnlocked() { return this.hasFrags(); }
  // 把存档里的能力 / 细胞强化应用到玩家身上
  applyAbilities() {
    const G = this.G; if (!G || !G.player) return;
    const st = this.load();
    G.player.abil.dbl = !!st.abil.dbl; G.player.abil.dash = !!st.abil.dash;
    G.player.abCdCut = (st.cells.cd || 0) * 0.08;
    if (G.player.abil) G.player.abCdCut = Math.max(G.player.abCdCut, 0);
  }

  /* ───────────────────────── 绑定 ───────────────────────── */
  bind(G) {
    this.G = G;
    this.elHud = $('story-hud'); this.elDlg = $('story-dialogue');
    const g = new THREE.Group(); g.name = 'tide_beacons';
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.4, 26, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x63f0ff, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 13; g.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.1, 28), new THREE.MeshBasicMaterial({ color: 0x63f0ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1; g.add(ring);
    g.visible = false; G.engine.scene.add(g);
    this.beacon = g; this.beaconBeam = beam; this.beaconRing = ring;
    // 5 片黑箱碎片的 3D 漂浮体
    const fm = new THREE.MeshBasicMaterial({ color: 0xc48bff });
    for (const f of FRAGS) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), fm);
      m.position.set(f.x, f.y, f.z); m.name = 'frag_' + f.id; G.engine.scene.add(m);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), new THREE.MeshBasicMaterial({ color: 0x8b5bff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.position.copy(m.position); G.engine.scene.add(glow);
      this.fragMeshes.push({ m, glow, f });
    }
    this._syncFrags();
  }
  _syncFrags() {
    const got = this.load().frags;
    for (const x of this.fragMeshes) { const on = !got.includes(x.f.id); x.m.visible = on; x.glow.visible = on; }
  }

  /* ───────────────────────── 启停 ───────────────────────── */
  start(chIdx) {
    if (!this.G) return;
    const G = this.G;
    const list = TIDE_CHAPTERS;
    this.ch = clamp(chIdx | 0, 0, list.length - 1);
    this.active = true; this.endingShown = false; this.sleepT = 0; this.soloDeadT = 0;
    this._wantNext = false; this.cellsMode = false; this.cellsRun = null;
    this._clearEnemies(); this.work = null; this.dialogue = null;
    this.def = list[this.ch]; this.objIdx = 0;
    if (this.elHud) this.elHud.classList.add('on');
    if (this.elDlg) this.elDlg.classList.remove('on');
    const rn = document.getElementById('round-no'); if (rn) rn.textContent = `潮汐之钥 · ${this.def.title}`;
    this.applyAbilities();
    G.player.spawnAt(this.def.spawn.x, this.def.spawn.y, this.def.spawn.z, this.def.spawn.yaw, true);
    G.player.setVital(100, 0, false); G.player.setMoney(600); G.player.setRole('assault'); G.player.resetLoadout();
    G.items.inv.add('bandage', 2); G.items.inv.add('medkit', 1);
    if (G.police) G.police.disable();
    G.hud.banner(`🌊 ${this.def.title}`, this.def.sub || '', 't', 3.4);
    G.hud.setHint('《潮汐之钥》：跟随左侧任务目标与青色光柱 · F 交互 / 推对话 · 空格×2 = 二段跳 · E = 影步冲刺', 10);
    this._spawnChapterEnemies();
    if (this.ch + 1 > this.unlocked() && !this.def.hidden) this.patch(st => { st.unlocked = Math.max(st.unlocked, this.ch + 1); });
    this._syncFrags();
    this.say(this.def.intro);
    this._renderHud(true);
  }
  stop() {
    this.active = false; this.cellsMode = false; this.cellsRun = null;
    this._clearEnemies(); this.work = null; this.dialogue = null;
    if (this.beacon) this.beacon.visible = false;
    if (this.elHud) this.elHud.classList.remove('on');
    if (this.elDlg) this.elDlg.classList.remove('on');
    const p = this.G && this.G.player; if (p) { if (p.stopLootAnim) p.stopLootAnim(); if (p.abCdCut) p.abCdCut = 0; }
  }

  /* ───────────────────────── 能力解锁 ───────────────────────── */
  unlock(kind) {
    const G = this.G;
    const st = this.patch(s => { s.abil[kind] = true; });
    G.player.abil[kind] = true;
    if (kind === 'dbl') { G.hud.notify('🪶 获得能力「鸦羽」：空中再按一次空格 = 二段跳', 'kill'); G.sfx.play('win', { vol: .5 }); }
    if (kind === 'dash') { G.hud.notify('💨 获得能力「影步」：按 E 向前突冲（0.9s 冷却 · 短暂无敌）', 'kill'); G.sfx.play('win', { vol: .5 }); }
    void st;
  }

  /* ───────────────────────── 敌人 ───────────────────────── */
  _spawnChapterEnemies() { for (const e of this.def.enemies || []) if (!e.spawnOn) this._spawnEnemy(e); }
  spawnOn(tag) { for (const e of this.def.enemies || []) if (e.spawnOn === tag && !this.enemies.find(x => x.def.id === e.id)) this._spawnEnemy(e, true); }
  _spawnEnemy(e, fx) {
    const G = this.G;
    const r = G.remote.addDummy('q_' + this.ch + '_' + e.id, e.x, e.z, e.yaw || Math.PI);
    r.dummyHome = [e.x, e.y, e.z, e.yaw || Math.PI];
    r.x = e.x; r.y = e.y; r.z = e.z; r.yaw = e.yaw || Math.PI;
    r.alive = true; r.hp = e.hp; r.maxHp = e.hp; r.armor = 0; r.helmet = 0;
    r.quest = true; r.questId = e.id; r.respawnAt = 1e15;
    r.info.name = e.name; r.info.team = 'CT'; r.weapon = 0;
    r.group.position.set(e.x, e.y, e.z); r.group.rotation.y = e.yaw || Math.PI;
    r.group.scale.setScalar(e.boss ? 1.26 : 1.0);
    this.enemies.push({ def: e, rec: r, alive: true, cool: 0.7 + Math.random() * 1.2, burst: 0, burstT: 0 });
    if (fx) {
      if (G.effects && G.effects.smokeCloud) G.effects.smokeCloud([e.x, e.y + 0.8, e.z], e.boss ? 2.8 : 1.6, 5);
      if (G.hud) G.hud.notify(`⚠ ${e.name} 出现了！`, 'warn');
      G.sfx && G.sfx.spatial && G.sfx.spatial('land', e.x, e.y + 1, e.z, { vol: 0.9, maxDist: 80 });
    }
  }
  _spawnAdhoc(id, name, x, y, z, hp, dmg, boss, range = 30) {
    return this._spawnEnemy(E({ id, name, x, y, z, hp, dmg, boss, range, fireEvery: boss ? 1.4 : 1.9, acc: boss ? 0.56 : 0.45 }), true);
  }
  _clearEnemies() { for (const en of this.enemies) { try { this.G.remote.remove(en.rec.id); } catch (e) {} } this.enemies = []; }
  _aliveOf(ids) { return this.enemies.filter(en => en.alive && (!ids || ids.includes(en.def.id))); }

  onKilled(r) {
    if (!r || !r.quest) return false;
    const en = this.enemies.find(x => x.rec === r || x.def.id === r.questId);
    r.respawnAt = 1e15;
    if (en && en.alive) {
      en.alive = false;
      this.G.hud.notify(`击杀 ${en.def.name}${en.def.boss ? '（首领）' : ''}`, 'kill');
      if (this.G.player.earnMoney) this.G.player.earnMoney(en.def.boss ? 700 : 130);
      this.G.sfx && this.G.sfx.play('kill', { vol: 0.7 });
      if (this.cellsMode && this.cellsRun) { this.cellsRun.kills++; this.cellsRun.cells += en.def.boss ? 12 : 1; }
    }
    return true;
  }
  onPlayerDead() { this.soloDeadT = 0; if (this.work) { this.work = null; this.G.player.stopLootAnim && this.G.player.stopLootAnim(); } }

  /* ───────────────────────── 对话 ───────────────────────── */
  say(lines) {
    if (!lines || !lines.length) return;
    this.dialogue = { lines: lines.slice(), i: 0, t: 0 }; this._renderDialogue();
  }
  _dialogueAdvance() {
    const d = this.dialogue; if (!d) return;
    d.i++; d.t = 0;
    if (d.i >= d.lines.length) { this.dialogue = null; if (this.elDlg) this.elDlg.classList.remove('on'); return; }
    this._renderDialogue();
  }
  _renderDialogue() {
    if (!this.elDlg) return;
    const d = this.dialogue; if (!d) { this.elDlg.classList.remove('on'); return; }
    const ln = d.lines[d.i];
    const narr = !ln.who || /碑|铭文|？？？|录音/.test(ln.who);
    this.elDlg.innerHTML = `<div class="sp-who">${ln.who || ''}</div><div class="sp-text">${ln.text}</div>
      <div class="sp-foot"><span>${d.i + 1}/${d.lines.length}</span><span>按 F / 空格 继续 ▸</span></div>`;
    this.elDlg.classList.add('on'); this.elDlg.classList.toggle('narr', narr);
    if (this.G && this.G.sfx) this.G.sfx.play('click', { vol: 0.35 });
  }

  /* ───────────────────────── 目标推进 ───────────────────────── */
  curObj() { return this.def && this.objIdx < this.def.objectives.length ? this.def.objectives[this.objIdx] : null; }
  _completeObj() {
    const o = this.curObj(); if (!o) return;
    this.objIdx++; this.work = null;
    const p = this.G.player; if (p.stopLootAnim) p.stopLootAnim();
    this.G.sfx && this.G.sfx.play('beep', { vol: 0.55 });
    if (o.onDone) { try { o.onDone(this); } catch (e) { console.error(e); } }
    const nx = this.curObj();
    if (!nx) { this._chapterDone(); return; }
    this.G.hud && this.G.hud.notify(`任务更新：${nx.text}`, 'info');
    this._renderHud(true);
  }
  _chapterDone() {
    const G = this.G, list = TIDE_CHAPTERS;
    G.hud.banner(`✅ ${this.def.title} · 完成`, '章节完成 · 奖励 +$400', 't', 3.2);
    G.sfx && G.sfx.play('win', { vol: 0.7 });
    G.player.earnMoney && G.player.earnMoney(400);
    const nextIdx = this.ch + 1;
    if (nextIdx < list.length && !list[nextIdx].hidden) this.patch(st => { st.unlocked = Math.max(st.unlocked, nextIdx + 1); });
    const outro = this.def.outro || [];
    if (outro.length) { this.say(outro); this.sleepT = 1.2; this._wantNext = true; }
    else { this._wantNext = true; this.sleepT = 0.2; }
    this._renderHud(true);
  }
  ending() {
    if (this.endingShown) return; this.endingShown = true;
    const G = this.G;
    this.patch(st => { st.unlocked = Math.max(st.unlocked, 18); st.normalEnd = true; });
    G.hud.banner('🏆 《潮汐之钥》 · 通关', '门后什么都没有——只有一片安静的海。', 't', 6.0);
    G.sfx && G.sfx.play('win', { vol: 0.9 });
    const frags = this.load().frags.length;
    this.say([
      { who: '夜枭', text: '门后是一片海。没有怪物，没有光。只有很多很多名字，刻在礁石上。' },
      { who: '柯尔 · 守门人', text: '「……那些人，是被黑箱拿走名字的人。包括你的搭档。」' },
      { who: '夜枭', text: '老猫？……他在哪？' },
      { who: '柯尔 · 守门人', text: `「他不在门后。他在门外——在你带着的碎片里。${frags >= FRAGS.length ? '五片都在……门后还有一扇门。' : '（收集全部 5 片黑箱碎片，会打开第二扇门……）'}」` },
      { who: '北辰 · 指挥官', text: '夜枭，门关了。……但岛还没沉。我们还有事没做完。' },
    ]);
    this.sleepT = 4.0; this._finishAfterDialogue = true;
  }
  trueEnding() {
    this.endingShown = true;
    const G = this.G;
    this.patch(st => { st.unlocked = 19; st.trueEnd = true; st.normalEnd = true; });
    G.hud.banner('🏆 真结局 · 《潮汐之钥》· 完', '你把名字还给了他', 't', 7.0);
    G.sfx && G.sfx.play('win', { vol: 0.95 });
    this.say([
      { who: '无面者', text: '「……原来我叫这个。……谢谢。」' },
      { who: '夜枭', text: '面具碎了。碎片落在海面上，像很久以前灯塔上的光。' },
      { who: '北辰 · 指挥官', text: '雾隐岛的地图更新了：岛名不再叫「雾隐」。' },
      { who: '北辰 · 指挥官', text: '它叫「柯尔岛」。—— 有些人守了一辈子，至少该留个名字。' },
      { who: '夜枭', text: '（真结局达成 · 隐藏剧情终结 · 《潮汐之钥》· 完）' },
    ]);
    this.sleepT = 4.0; this._finishAfterDialogue = true;
  }

  /* ───────────────────────── 细胞回廊（Roguelite） ───────────────────────── */
  startCells() {
    const G = this.G; if (!G || !G.player) return;
    const A = PLACES.arena;
    this.cellsMode = true; this.active = true; this.def = { title: '细胞回廊', objectives: [] }; this.objIdx = 0; this.dialogue = null;
    const st = this.load();
    this.cellsRun = { wave: 0, cells: 0, kills: 0, t: 0, inter: 0, over: false };
    if (this.elHud) this.elHud.classList.add('on');
    this.applyAbilities();
    G.player.spawnAt(A.x, 0, A.z + 17, Math.PI, true);
    G.player.setVital(100, 0, false); G.player.resetLoadout(); G.player.setRole('assault');
    G.items.inv.add('medkit', 1); G.items.inv.add('bandage', 2);
    G.player.abCdCut = Math.max(0, (st.cells.cd || 0) * 0.08);
    G.hud.banner('🧬 细胞回廊', '8 波随机敌人 · 每清一波三选一增益 · 阵亡保留「细胞」永久强化', 't', 4.2);
    G.hud.setHint('细胞回廊：清空每一波 → 随机增益 → 下一波更强；阵亡后回竞技场入口，细胞自动转为永久强化', 10);
    this._cellsNextWave();
    this._renderHud(true);
  }
  _cellsNextWave() {
    const G = this.G, A = PLACES.arena, run = this.cellsRun; if (!run) return;
    run.wave++;
    if (run.wave > this.cellsWaves) { this._cellsFinish(true); return; }
    const n = run.wave, cnt = 2 + n, hp = 120 + n * 42, dmg = 8 + n * 0.9;
    const loot = this.load().cells;
    const pw = 1 + (loot.pw || 0) * 0.08;   // 永久强化：回廊伤害（对敌人血量折算）
    for (let i = 0; i < cnt; i++) {
      const a = i / cnt * Math.PI * 2 + n * 0.7, r = 9 + (i % 3) * 4.5;
      this._spawnEnemy(E({ id: 'w' + n + '_' + i, name: `细胞傀儡 Lv.${n}`, x: A.x + Math.cos(a) * r, y: 0, z: A.z + Math.sin(a) * r, hp: Math.round(hp * pw), dmg, range: 30, fireEvery: 1.9, acc: 0.45 }));
    }
    if (n === this.cellsWaves) this._spawnEnemy(E({ id: 'king', name: '细胞之王', x: A.x, y: 0, z: A.z - 8, hp: 1700, dmg: 16, range: 44, fireEvery: 1.35, acc: 0.56, boss: true }));
    G.hud.notify(`🧬 第 ${n} / ${this.cellsWaves} 波 —— ${cnt} 个敌人${n === this.cellsWaves ? ' + 细胞之王' : ''}`, n === this.cellsWaves ? 'warn' : 'info');
    G.sfx && G.sfx.play('beep', { vol: 0.6 });
  }
  _cellsBoon() {
    const G = this.G, run = this.cellsRun;
    const b = CELL_BOONS[Math.floor(Math.random() * CELL_BOONS.length)];
    try { b.fn(this); } catch (e) {}
    run.cells += 3 + run.wave;
    if (G.hud) G.hud.notify(`✨ 回廊增益：${b.t}（细胞 +${3 + run.wave}）`, 'kill');
    G.sfx && G.sfx.play('buy', { vol: .7 });
  }
  _cellsFinish(win) {
    const G = this.G, run = this.cellsRun; if (!run || run.over) return;
    run.over = true;
    const st = this.load();
    const ladder = Math.floor((st.cells.bank + run.cells) / 10);
    let left = run.cells;
    for (const t of CELL_TIERS) { /* 自动按顺序升级 */ }
    // 简化：每 10 细胞自动加一档，顺序 cd → hp → pw 循环
    let total = (st.cells.cd || 0) + (st.cells.hp || 0) + (st.cells.pw || 0);
    while (Math.floor((st.cells.bank + left) / 10) > total && total < 18) {
      const k = CELL_TIERS[total % 3].k; st.cells[k] = (st.cells[k] || 0) + 1; left -= 10; total++;
    }
    st.cells.bank += left; st.cells.runs = (st.cells.runs || 0) + 1;
    st.cells.best = Math.max(st.cells.best || 0, win ? this.cellsWaves : run.wave - 1);
    this.save(st);
    this.cellsMode = false;
    G.hud.banner(win ? '🏆 细胞回廊 · 通关' : '💀 回廊阵亡', `到达第 ${win ? this.cellsWaves : run.wave - 1} 波 · 击杀 ${run.kills} · 细胞 +${run.cells} · 累计 ${st.cells.bank}（永久强化：影步冷却 ${st.cells.cd} 档 / 生命 ${st.cells.hp} 档 / 伤害 ${st.cells.pw} 档）`, 't', 5.5);
    G.sfx && G.sfx.play(win ? 'win' : 'deny', { vol: .8 });
    this.active = false; if (this.elHud) this.elHud.classList.remove('on');
    this._clearEnemies();
    G.player.spawnAt(PLACES.arenaGate.x, 0, PLACES.arenaGate.z + 2, 0, true);
    G.player.setVital(100, 0, false);
    const st2 = this.load(); G.player.abCdCut = Math.max(0, (st2.cells.cd || 0) * 0.08);
    this.cellsRun = null;
    void ladder;
  }

  /* ───────────────────────── 交互（F） ───────────────────────── */
  _nearXY(x, y, z, r) { const p = this.G.player; return Math.hypot(p.pos.x - x, p.pos.z - z) <= r && Math.abs(p.pos.y - (y || 0)) <= 3.6; }
  _near(o) { return this._nearXY(o.x, o.y || 0, o.z, o.r || 6); }

  // 非章节模式下的自由交互点（单人 / 故事模式也能玩：细胞回廊入口 / 守桥人 / 深渊之门）
  freePrompt() {
    const p = this.G.player, P = PLACES;
    if (this._nearXY(P.arenaGate.x, 0, P.arenaGate.z - 2, 4.5)) return '进入「细胞回廊」试炼（F）';
    if (this._nearXY(P.hermit.x, 0, P.hermit.z, 4.2)) return '与「无名守桥人」交谈（F）';
    if (this._nearXY(P.abyss.x, 0, P.abyss.z + 2.5, 5.5)) return this.hasFrags() ? '推开「深渊之门」（F）' : `「深渊之门」被封印 —— 黑箱碎片 ${this.load().frags.length}/5（F 查看）`;
    void p; return '';
  }
  tryFreeUse() {
    const G = this.G, P = PLACES;
    this.HI_ = null;
    if (this._nearXY(P.arenaGate.x, 0, P.arenaGate.z - 2, 4.5)) { this.startCells(); return true; }
    if (this._nearXY(P.hermit.x, 0, P.hermit.z, 4.2)) {
      this.patch(s => { s.hermit = true; });
      this.say([
        { who: '无名守桥人', text: '「……又一个过桥的。桥是我修的。三十年前，桥的尽头，原本是修道院。」' },
        { who: '无名守桥人', text: '「岛上散着五片『黑箱碎片』——是黑曜从门里挖出来的。集齐五片，门后会有人应你。」' },
        { who: '无名守桥人', text: '「别问我是谁。我早把名字，还给这门了。」' },
      ]);
      return true;
    }
    if (this._nearXY(P.abyss.x, 0, P.abyss.z + 2.5, 5.5)) {
      const st = this.load();
      if (st.frags.length >= FRAGS.length) {
        const idx = TIDE_CHAPTERS.findIndex(c => c.hidden);
        // 进入隐藏章节（需要已在本局可玩状态：直接开隐藏章节）
        if (!this.active) { this.start(idx); return true; }
        this.start(idx); return true;
      }
      G.hud.notify(`「深渊之门」被封印：黑箱碎片 ${st.frags.length}/5（在雾隐岛与桥上寻找紫色浮空碎片）`, 'warn');
      G.sfx && G.sfx.play('deny', { vol: .6 });
      return true;
    }
    return false;
  }

  promptText() {
    if (!this.active) return '';
    if (this.dialogue) return '按 F / 空格 推进对话';
    if (this.work) return '';
    if (this.cellsMode) return '';
    const o = this.curObj();
    if (o && o.type === 'interact' && this._near(o)) return o.prompt || '按 F 交互';
    return '';
  }
  interact() {
    if (this.dialogue) { this._dialogueAdvance(); return true; }
    if (!this.active || this.cellsMode) return false;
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

  /* ───────────────────────── 敌人开火 ───────────────────────── */
  _enemyFire(en) {
    const G = this.G, p = G.player, e = en.def;
    if (!p.alive) return;
    const mp = [en.rec.x, en.rec.y + 1.35 * (e.boss ? 1.2 : 1), en.rec.z];
    if (G.effects && G.effects.muzzleFlash) G.effects.muzzleFlash(mp, null, { size: e.boss ? 0.6 : 0.36, light: 9 });
    if (G.sfx && G.sfx.spatial) G.sfx.spatial(e.boss ? 'sniper' : (e.id % 2 ? 'rifle' : 'smg'), mp[0], mp[1], mp[2], { vol: 0.9, maxDist: 90 });
    if (Math.random() < e.acc) {
      let dmg = e.dmg * (0.85 + Math.random() * 0.3);
      if (p.armor > 0) { const ab = Math.min(p.armor, dmg * 0.5); p.armor = Math.max(0, p.armor - ab); dmg -= ab; }
      dmg = Math.max(1, dmg); p.hp = Math.max(0, p.hp - dmg);
      G.hud.setVital(p.hp, p.armor, p.helmet); G.hud.hurt(dmg, e.x, e.z, false);
      G.sfx && G.sfx.play('hit', { vol: 0.6 });
      if (p.hp <= 0) p.die(e.name, e.boss ? 'ak47' : 'mp5', false);
    } else if (G.effects && G.effects.tracer) {
      try { G.effects.tracer(mp, [p.pos.x + (Math.random() - 0.5), p.pos.y + 1.4, p.pos.z + (Math.random() - 0.5)]); } catch (err) {}
    }
  }

  /* ───────────────────────── 每帧 ───────────────────────── */
  update(dt) {
    this._fragT -= dt;
    // 碎片漂浮动画 + 拾取（非细胞回廊时）
    if (this.fragMeshes.length) {
      const t = (this._fragT = this._fragT - 0 + 0), time = performance.now() / 1000;
      const got = this.load().frags;
      const p = this.G.player;
      for (const x of this.fragMeshes) {
        if (got.includes(x.f.id)) continue;
        x.m.rotation.y = time * 1.3 + x.f.x; x.m.position.y = x.f.y + Math.sin(time * 2 + x.f.z) * 0.12;
        x.glow.position.y = x.m.position.y;
        if (p && p.alive && !this.cellsMode && Math.hypot(p.pos.x - x.f.x, p.pos.z - x.f.z) < 2.4 && Math.abs(p.pos.y + 1 - x.f.y) < 2.6) {
          const st = this.load(); if (!st.frags.includes(x.f.id)) { st.frags.push(x.f.id); this.save(st); }
          x.m.visible = false; x.glow.visible = false;
          this.G.hud.notify(`🟣 拾取「${x.f.name}」（黑箱碎片 ${this.load().frags.length}/${FRAGS.length}）`, 'kill');
          this.G.sfx && this.G.sfx.play('buy', { vol: .8 });
          if (this.load().frags.length >= FRAGS.length) this.G.hud.notify('五片黑箱碎片已集齐：前往雾隐岛南岸「深渊之门」', 'warn');
        }
      }
      void t;
    }
    if (!this.active) return;
    const G = this.G, p = G.player; this.t += dt;
    if (this.dialogue) {
      this.dialogue.t += dt;
      if (this.dialogue.t > 7.5 + this.dialogue.lines[this.dialogue.i].text.length * 0.08) this._dialogueAdvance();
    }
    /* ── 细胞回廊模式 ── */
    if (this.cellsMode && this.cellsRun) {
      const run = this.cellsRun;
      if (!p.alive) {
        this.soloDeadT += dt;
        if (this.soloDeadT > 1.6) { this.soloDeadT = 0; this._cellsFinish(false); }
        return;
      }
      this._updateEnemies(dt, p);
      const alive = this.enemies.filter(e => e.alive && e.rec.alive).length;
      if (alive === 0 && !this._cellsInter) {
        this._cellsInter = 2.2;
        this._cellsBoon();
      }
      if (this._cellsInter > 0) { this._cellsInter -= dt; if (this._cellsInter <= 0) { this._cellsInter = 0; this._cellsNextWave(); } }
      this._hudT -= dt; if (this._hudT <= 0) { this._hudT = 0.2; this._renderCellsHud(); }
      this._updateBeacon(null);
      return;
    }
    /* ── 章节模式 ── */
    if (this._wantNext) {
      if (!this.dialogue) { this.sleepT -= dt; if (this.sleepT <= 0) { this._wantNext = false; const nx = this.ch + 1; if (nx < TIDE_CHAPTERS.length && !TIDE_CHAPTERS[nx].hidden) this.start(nx); else this.stop(); } }
      return;
    }
    if (this._finishAfterDialogue) {
      if (!this.dialogue) { this.sleepT -= dt; if (this.sleepT <= 0) { this._finishAfterDialogue = false; if (G.hud) G.hud.setHint('《潮汐之钥》章节完成 · 可回主菜单选章 / 继续探索雾隐岛与细胞回廊', 12); } }
      return;
    }
    if (!p.alive) {
      this.soloDeadT += dt;
      if (this.soloDeadT > 2.4) {
        this.soloDeadT = 0;
        p.spawnAt(this.def.spawn.x, this.def.spawn.y, this.def.spawn.z, this.def.spawn.yaw, false, true);
        p.setVital(100, Math.max(p.armor, 0), p.helmet);
        G.hud.notify('已在本章起点重新部署', 'info');
      }
      return;
    }
    if (this.work) {
      const w = this.work, o = w.obj; w.t += dt;
      if (!this._near(o)) { this.work = null; p.stopLootAnim && p.stopLootAnim(); G.hud.notify('已中断', 'warn'); }
      else if (w.t >= w.dur) { this.work = null; p.stopLootAnim && p.stopLootAnim(); this._completeObj(); return; }
    }
    const o = this.curObj();
    if (o && !this.work) {
      if (o.type === 'goto' && this._near(o)) { this._completeObj(); return; }
      if (o.type === 'kill' && this._aliveOf(o.ids).length === 0) { this._completeObj(); return; }
    }
    this._updateEnemies(dt, p);
    // 光柱
    let wp = null; const o2 = this.curObj();
    if (o2) {
      if (o2.type === 'goto' || o2.type === 'interact') wp = { x: o2.x, y: o2.y || 0, z: o2.z };
      else if (o2.type === 'kill') { const a = this._aliveOf(o2.ids)[0]; if (a) wp = { x: a.rec.x, y: a.rec.y, z: a.rec.z }; }
    }
    this._updateBeacon(wp);
    this._hudT -= dt; if (this._hudT <= 0) { this._hudT = 0.2; this._renderHud(); }
  }
  _updateBeacon(wp) {
    if (!this.beacon) return;
    if (wp) {
      this.beacon.visible = true; this.beacon.position.set(wp.x, wp.y, wp.z);
      this.beaconBeam.material.opacity = 0.16 + 0.08 * (0.5 + 0.5 * Math.sin(this.t * 2.6));
      this.beaconRing.scale.setScalar(1 + 0.1 * Math.sin(this.t * 3));
    } else this.beacon.visible = false;
  }
  _updateEnemies(dt, p) {
    const G = this.G;
    for (const en of this.enemies) {
      if (!en.alive || !en.rec.alive) continue;
      const e = en.def, rec = en.rec;
      if (rec.hitFlash > 0) rec.hitFlash -= dt;
      const dx = p.pos.x - rec.x, dz = p.pos.z - rec.z, d = Math.hypot(dx, dz);
      const dy = Math.abs(p.pos.y - rec.y);
      if (d > e.range || dy > 3.4) { en.cool = Math.max(en.cool, 0.5); en.burst = 0; continue; }
      const targetYaw = Math.atan2(-dx, -dz);
      let dyaw = targetYaw - rec.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      rec.yaw += clamp(dyaw, -3.5 * dt, 3.5 * dt);
      if (en.burst > 0) { en.burstT -= dt; if (en.burstT <= 0) { en.burst--; en.burstT = 0.14; this._enemyFire(en); } continue; }
      en.cool -= dt;
      if (en.cool <= 0) { en.cool = e.fireEvery * (0.8 + Math.random() * 0.5); if (e.boss) en.burst = 3; this._enemyFire(en); }
    }
    void G;
  }
  waypoint() {
    if (this.cellsMode) return null;
    const o = this.curObj(); if (!o) return null;
    if (o.type === 'goto' || o.type === 'interact') return { x: o.x, z: o.z, y: o.y || 0 };
    if (o.type === 'kill') { const a = this._aliveOf(o.ids)[0]; if (a) return { x: a.rec.x, z: a.rec.z, y: a.rec.y }; }
    return null;
  }
  _renderCellsHud() {
    if (!this.elHud || !this.cellsRun) return;
    const run = this.cellsRun, st = this.load().cells, alive = this.enemies.filter(e => e.alive && e.rec.alive).length;
    const sig = 'c|' + run.wave + '|' + alive + '|' + run.cells + '|' + run.kills;
    if (sig === this._hudSig) return; this._hudSig = sig;
    this.elHud.innerHTML = `<div class="sp-head"><span class="sp-tag">🧬 细胞回廊</span><b>第 ${Math.min(run.wave, this.cellsWaves)} / ${this.cellsWaves} 波</b><span class="sp-sub">Roguelite 试炼</span></div>
      <ul class="sp-objs"><li class="cur"><i>▸</i><span>清空当前波次（剩余 ${alive}）</span></li><li class="todo"><i>○</i><span>每清一波：随机增益 + 细胞</span></li></ul>
      <div class="sp-foot2"><span class="sp-dist">细胞 ${run.cells} · 击杀 ${run.kills}</span><span class="sp-ch">银行 ${st.bank}</span></div>`;
  }
  _renderHud(force) {
    if (!this.elHud || this.cellsMode) return;
    const p = this.G.player, o = this.curObj(), list = TIDE_CHAPTERS;
    let dist = '';
    if (o) {
      let tx = o.x, ty = o.y || 0, tz = o.z;
      if (o.type === 'kill') { const a = this._aliveOf(o.ids)[0]; if (a) { tx = a.rec.x; ty = a.rec.y; tz = a.rec.z; } }
      const d = Math.hypot(p.pos.x - tx, p.pos.z - tz), dy = p.pos.y - ty;
      dist = d < 2.5 && Math.abs(dy) < 3 ? '● 已到达' : `◈ ${d.toFixed(0)}m${dy < -3 ? ' · 在下方' : dy > 3 ? ' · 在上方' : ''}`;
    }
    const sig = this.ch + '|' + this.objIdx + '|' + this.enemies.filter(e => e.alive).length + '|' + dist + '|' + (this.work ? (this.work.t / this.work.dur).toFixed(1) : '');
    if (!force && sig === this._hudSig) return;
    this._hudSig = sig;
    const rows = (this.def.objectives || []).map((ob, i) => {
      const st = i < this.objIdx ? 'done' : i === this.objIdx ? 'cur' : 'todo';
      return `<li class="${st}"><i>${st === 'done' ? '✓' : st === 'cur' ? '▸' : '○'}</i><span>${ob.text}</span></li>`;
    }).join('');
    const wb = this.work ? `<div class="sp-prog"><i style="width:${Math.min(100, (this.work.t / this.work.dur) * 100).toFixed(0)}%"></i></div>` : '';
    const ab = `🪶${p.abil.dbl ? '✓' : '—'} 💨${p.abil.dash ? '✓' : '—'} 🟣${this.load().frags.length}/5`;
    this.elHud.innerHTML = `<div class="sp-head"><span class="sp-tag">🌊 潮汐之钥</span><b>${this.def.title}</b><span class="sp-sub">${this.def.sub || ''}</span></div>
      <ul class="sp-objs">${rows}</ul>
      <div class="sp-foot2"><span class="sp-dist">${dist}</span><span class="sp-ch">${ab}</span></div>${wb}`;
    void list;
  }
}
