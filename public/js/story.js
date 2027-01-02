/* ═══════════════════════════════════════════════════════════════════════════
 *  CS3D v2.6 · story.js —— 故事模式《黑箱档案》（StorySystem）
 *  · 单机剧情战役 · 9 章完整故事：失踪的线人 → 1314 的房卡 → 黑箱研究所 → 地铁惊魂 → 远古遗迹 → 黑箱核心 → 冷却危机 → 联合指挥大楼 → 终章 · 净化协议
 *  · 对话字幕（F / 空格 / 点击 推进，超时自动推进）、任务目标追踪（前往 / 击杀 / 交互 / 坚守 / 破译）、3D 光柱路径点、雷达标记
 *  · 章节敌人：黑曜雇佣兵 / 黑箱保安 / 清道夫 / 守墓者 / 零号·黑箱 / 黑曜守卫 / 黑曜执行董事 陈曜（会开火、有命中判定与受击反馈）；支持 spawnOn 标签与 wave 分批增援
 *  · 进度存 localStorage（cs3d_story_v26），主菜单可挑选已解锁章节
 *  · v4.42：全模式「不传送」—— 章节衔接保留玩家当前位置 / 装备 / 金钱，自行跑图前往下一目标；阵亡原地（最后安全落点）重新部署
 *  · v4.43：剧情逻辑线延长为 9 章（原终章 → 第六章，续写「冷却危机 / 联合指挥大楼 / 净化协议」三章）；新增 hold 区域坚守计时（含分批波次增援）与 hack 多点破译 两种任务目标逻辑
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
      { who: '北辰 · 指挥官', text: '等等——B4 遗迹入口被一扇符文石门封着，硬闯没用。三把远古古钥散落在东地下街（青铜）、B2 中央站厅（符文）、B3 泵房（黑曜），集齐了再去开石门。' },
    ],
    enemies: [
      E({ id: 'e1', name: '清道夫', x: 67.6, y: -4, z: 18, hp: 150 }),
      E({ id: 'e2', name: '清道夫', x: 56, y: -16, z: 13, hp: 160 }),
      E({ id: 'e3', name: '清道夫', x: 61, y: -16, z: 19, hp: 160 }),
      E({ id: 'e4', name: '清道夫', x: 73.5, y: -22, z: 16, hp: 160 }),
    ],
    objectives: [
      { type: 'goto', text: '前往岛东侧的「东地下街」入口', x: 67.6, y: 0, z: 16, r: 4.2 },
      // v4.61：远古遗迹被符文封印锁住——先在 B1/B2/B3 三处拾齐三把远古古钥，才能嵌入泵房东侧石门下到 B4
      { type: 'goto', text: '在东地下街小吃街找到「青铜古钥」', x: 50.5, y: -4, z: 12.4, r: 3.8, onDone: (S) => { const rg = S.G && S.G.relicgate; if (rg) rg.tryCollect('k1', false); } },
      { type: 'goto', text: '经商业街中央楼梯下到 B2「中央站厅」，找到「符文古钥」', x: 5.6, y: -10, z: 12.0, r: 3.8, onDone: (S) => { const rg = S.G && S.G.relicgate; if (rg) rg.tryCollect('k2', false); } },
      { type: 'goto', text: '沿东地下街「东竖井」下到 B3「泵房」，找到「黑曜古钥」', x: 56.2, y: -16, z: 12.6, r: 3.8, onDone: (S) => { const rg = S.G && S.G.relicgate; if (rg) rg.tryCollect('k3', false); } },
      { type: 'kill', text: '击退泵房的黑曜「清道夫」小队 ×3', ids: ['e2', 'e3', 'e4'] },
      {
        type: 'interact', text: '将三把古钥嵌入钥槽，开启「远古遗迹 · 封印石门」', x: 63.6, y: -16, z: 15.8, r: 3.6, t: 1.8, prompt: '将三把古钥嵌入钥槽 · 开启「远古遗迹 · 封印石门」',
        onDone: (S) => { const rg = S.G && S.G.relicgate; if (rg) rg.ensureOpen('🔓 三把古钥嵌入钥槽——「远古遗迹 · 封印石门」缓缓下沉，通往 B4 的楼梯打开了！'); },
      },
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

  /* ───────────── 第六章（原终章 · v4.43 起为第一幕收束，后面接续 7~9 章） ───────────── */
  {
    title: '第六章 · 黑箱核心', sub: 'BLACKBOX CORE · B3 反应堆大厅 · 05:00',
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
            { who: '沈默 · 零号', text: '……打爆它？呵。核心不过是台终端，真正的主密钥，早就不在这间地下室里了。' },
          ]);
        },
      },
      { type: 'kill', text: '击败「零号 · 黑箱」及其护卫（5 人）', ids: ['e1', 'g1', 'g2', 'g3', 'g4', 'boss'] },
      { type: 'interact', text: '摧毁黑箱核心（西侧冷却管）', x: -24.4, y: -16, z: -8.8, r: 5, t: 3.2, prompt: '按 F 摧毁黑箱核心' },
    ],
    outro: [
      { who: '北辰 · 指挥官', text: '核心熄灭了。可零号临死前把一段指令传了出去——「净化协议」：全岛神经接口将在 40 分钟后执行清除。' },
      { who: '夜枭', text: '……刚才那段广播，是老猫的声音。他还活着？' },
      { who: '老猫 · 广播', text: '夜枭！我在东郊军区的联合指挥大楼——他们要把我转走！主密钥被黑曜带去东岸环球金融中心了！' },
      { who: '北辰 · 指挥官', text: '坏消息：核心一毁，反应堆冷却回路开始过热。先去东竖井底下的 B3 泵房重启紧急冷却泵，不然整层地下都会熔穿。' },
      { who: '北辰 · 指挥官', text: '别传送——从研究所经下水道跑到泵房，重启冷却泵之后再想办法去军区救老猫。' },
    ],
  },

  /* ───────────── 第七章 ───────────── */
  {
    title: '第七章 · 冷却危机', sub: 'BLACKBOX LAB · B3 泵房 · 05:20',
    spawn: { x: -22, y: -16, z: -17, yaw: 0 },
    intro: [
      { who: '北辰 · 指挥官', text: '反应堆读数已经飘红。B3 泵房在研究所东侧下水道尽头、东竖井底下——跑过去，重启紧急冷却泵。' },
      { who: '夜枭', text: '冷却泵一开，黑曜的增援肯定也会顺着下水道摸过来。我尽量快。' },
    ],
    enemies: [
      E({ id: 'e1', name: '清道夫', x: 54, y: -16, z: 12.2, hp: 160, wave: 1, waveAt: 0 }),
      E({ id: 'e2', name: '清道夫', x: 62, y: -16, z: 15, hp: 160, wave: 1, waveAt: 0 }),
      E({ id: 'e3', name: '清道夫', x: 59, y: -16, z: 20, hp: 160, wave: 1, waveAt: 0 }),
      E({ id: 'w1', name: '清道夫', x: 53.5, y: -16, z: 18.5, hp: 160, wave: 1, waveAt: 14 }),
      E({ id: 'w2', name: '清道夫', x: 62, y: -16, z: 18.5, hp: 160, wave: 1, waveAt: 14 }),
      E({ id: 'w3', name: '黑曜工兵', x: 56.5, y: -16, z: 11.2, hp: 190, wave: 1, waveAt: 28 }),
      E({ id: 'w4', name: '黑曜工兵', x: 62.2, y: -16, z: 12.5, hp: 190, wave: 1, waveAt: 28 }),
      E({ id: 'b1', name: '黑曜重装', x: 61, y: -16, z: 20.5, hp: 280, dmg: 11, wave: 1, waveAt: 28 }),
    ],
    objectives: [
      { type: 'goto', text: '从研究所经下水道跑到东竖井底下的 B3「泵房」', x: 58, y: -16, z: 16, r: 5 },
      { type: 'hold', text: '重启紧急冷却泵，并在泵房内坚守 45 秒（敌人会分批增援）', x: 58, y: -16, z: 16, r: 6.2, t: 45, warn: '已离开泵房坚守区域，冷却泵重启中断！' },
    ],
    outro: [
      { who: '北辰 · 指挥官', text: '冷却回路恢复了，反应堆温度正在回落。干得好，夜枭。' },
      { who: '老猫 · 广播', text: '夜枭！他们要把我押去停机坪！联合指挥大楼——东郊军区，快来！' },
      { who: '北辰 · 指挥官', text: '联合指挥大楼在东郊军区，正门朝西。从泵房出来走下水道回地面，或从东竖井上东地下街，找辆车或坐地铁跑图过去。' },
      { who: '北辰 · 指挥官', text: '大厅里有黑曜守卫和 3 处终端。清掉守卫，破译终端拿到拘留室门禁，把老猫带出来。' },
    ],
  },

  /* ───────────── 第八章 ───────────── */
  {
    title: '第八章 · 联合指挥大楼', sub: 'JOINT HQ · 东郊军区 · 05:55',
    spawn: { x: 202.5, y: 0, z: -35, yaw: -Math.PI / 2 },
    intro: [
      { who: '北辰 · 指挥官', text: '东郊军区，联合指挥大楼。正门朝西——黑曜借军区的名义，把老猫关在了大厅后侧的拘留室。' },
      { who: '夜枭', text: '又是黑曜。这次连军区都借上了。' },
      { who: '北辰 · 指挥官', text: '大厅里有 5 名黑曜守卫。清掉他们，破译大厅里 3 处黑曜终端，拿到拘留室门禁，再救老猫。' },
    ],
    enemies: [
      E({ id: 'g1', name: '黑曜守卫', x: 216, y: 0, z: -36, hp: 180, wave: 1 }),
      E({ id: 'g2', name: '黑曜守卫', x: 226, y: 0, z: -42, hp: 180, wave: 1 }),
      E({ id: 'g3', name: '黑曜守卫', x: 240, y: 0, z: -34, hp: 180, wave: 1 }),
      E({ id: 'g4', name: '黑曜守卫', x: 248, y: 0, z: -42, hp: 180, wave: 1 }),
      E({ id: 'b1', name: '黑曜重装', x: 232, y: 0, z: -20, hp: 300, dmg: 11, wave: 1 }),
    ],
    objectives: [
      { type: 'goto', text: '前往东郊军区「联合指挥大楼」正门（西门）', x: 205, y: 0, z: -35, r: 5 },
      { type: 'kill', text: '肃清大楼大厅里的黑曜守卫（5 人）', ids: ['g1', 'g2', 'g3', 'g4', 'b1'] },
      {
        type: 'hack', text: '破译大厅里的 3 处黑曜终端，取得拘留室门禁',
        points: [
          { x: 259.2, y: 0, z: -44, r: 3.0, t: 1.3, label: '东墙档案终端', prompt: '按 F 破译档案终端' },
          { x: 259.4, y: 0, z: -52.5, r: 3.0, t: 1.3, label: '东墙保险柜终端', prompt: '按 F 破译保险柜终端' },
          { x: 218, y: 0, z: -49.4, r: 3.0, t: 1.3, label: '值班台终端', prompt: '按 F 破译值班台终端' },
        ],
        onDone: (S) => {
          S.say([
            { who: '北辰 · 指挥官', text: '三处终端对上了——拘留室门禁已解除，就在大厅后侧、值班台旁边。' },
          ]);
        },
      },
      {
        type: 'interact', text: '打开拘留室门禁，救出老猫', x: 236, y: 0, z: -50, r: 4.5, t: 2.4, prompt: '按 F 打开拘留室门禁',
        onDone: (S) => {
          S.say([
            { who: '老猫', text: '咳咳……夜枭！你可算来了。他们要把我押上直升机，幸亏你先到。' },
            { who: '老猫', text: '主密钥在黑曜资本东岸总部——环球金融中心 1F 的中继机房。零号的「净化协议」，就是从那儿下发的。' },
          ]);
        },
      },
    ],
    outro: [
      { who: '老猫', text: '我这腿坐麻了，先撤了。夜枭，东岸金融区在全岛最东边——环球金融中心是那儿最高的楼，72 层。' },
      { who: '北辰 · 指挥官', text: '从军区出去找辆车，或者坐地铁再步行过去——别传送，跑图。环球金融中心的东门正对东岸大道。' },
      { who: '北辰 · 指挥官', text: '大厅里有黑曜安保小队；老板陈曜是黑曜资本的执行董事，主密钥只认他的生物签名。先破译中继服务器，再动主密钥终端。' },
      { who: '夜枭', text: '老猫，你先撤。我去把黑曜的账，一次结清。' },
    ],
  },

  /* ───────────── 终章 ───────────── */
  {
    title: '终章 · 净化协议', sub: 'GLOBAL FINANCE CENTER · 东岸金融区 · 06:35',
    spawn: { x: 358, y: 0, z: -284, yaw: Math.PI / 2 },
    intro: [
      { who: '北辰 · 指挥官', text: '环球金融中心，东岸最高的那栋。中继机房在一楼大厅深处，净化协议的主密钥终端就在南墙金库旁。' },
      { who: '老猫 · 通讯', text: '大厅里有黑曜的安保小队，陈曜亲自坐镇。主密钥只认他的生物签名——小心，他比零号能打。' },
      { who: '夜枭', text: '那就先破译中继服务器，再请他把主密钥交出来。' },
    ],
    enemies: [
      E({ id: 'h1', name: '黑曜安保', x: 326, y: 0, z: -292, hp: 190, wave: 1 }),
      E({ id: 'h2', name: '黑曜安保', x: 340, y: 0, z: -294, hp: 190, wave: 1 }),
      E({ id: 'h3', name: '黑曜安保', x: 346, y: 0, z: -280, hp: 190, wave: 1 }),
      E({ id: 'h4', name: '黑曜安保', x: 322, y: 0, z: -282, hp: 190, wave: 1 }),
      E({ id: 'chen', name: '陈曜 · 黑曜执行董事', x: 336, y: 0, z: -266, hp: 1300, dmg: 15, range: 36, fireEvery: 1.6, acc: 0.55, boss: true, spawnOn: 'obj4' }),
      E({ id: 'cg1', name: '黑曜亲卫', x: 330, y: 0, z: -270, hp: 220, spawnOn: 'obj4' }),
      E({ id: 'cg2', name: '黑曜亲卫', x: 342, y: 0, z: -270, hp: 220, spawnOn: 'obj4' }),
    ],
    objectives: [
      { type: 'goto', text: '前往东岸「环球金融中心」东门（东岸大道）', x: 357, y: 0, z: -284, r: 5.5 },
      {
        type: 'goto', text: '进入 1F「中继大厅」', x: 334, y: 0, z: -296, r: 6.5,
        onDone: (S) => {
          S.say([
            { who: '陈曜 · 广播', text: '夜枭……你毁了零号，毁了研究所，现在还想动我的主密钥？' },
            { who: '陈曜 · 广播', text: '安保小队，招待客人。记住——净化协议启动后，这座岛上的每个人都会是黑曜的资产。' },
          ]);
        },
      },
      { type: 'kill', text: '击退中继大厅的黑曜安保小队（4 人）', ids: ['h1', 'h2', 'h3', 'h4'] },
      {
        type: 'hack', text: '破解大厅里的 3 座中继服务器，解除金库门禁',
        points: [
          { x: 316.6, y: 0, z: -304.4, r: 3.0, t: 1.5, label: '西北中继服务器', prompt: '按 F 破解西北中继服务器' },
          { x: 320, y: 0, z: -275.6, r: 3.0, t: 1.5, label: '前台中继服务器', prompt: '按 F 破解前台中继服务器' },
          { x: 352.2, y: 0, z: -262, r: 3.0, t: 1.5, label: '东南中继服务器', prompt: '按 F 破解东南中继服务器' },
        ],
        onDone: (S) => {
          S.say([
            { who: '北辰 · 指挥官', text: '三座中继服务器离线，金库门禁解除！主密钥终端就在南墙金库旁——快，陈曜要亲自出手了！' },
          ]);
        },
      },
      {
        type: 'interact', text: '接入南墙的「主密钥终端」', x: 336, y: 0, z: -258.6, r: 4.5, t: 3.0, prompt: '按 F 接入主密钥终端', tag: 'obj4',
        onDone: (S) => {
          S.spawnOn('obj4');
          S.say([
            { who: '陈曜 · 黑曜执行董事', text: '想用我的签名终止净化协议？做梦——黑曜的名单上，下一个名字就是你！' },
            { who: '北辰 · 指挥官', text: '陈曜和他的亲卫出来了！干掉他，再回终端终止净化协议！' },
          ]);
        },
      },
      { type: 'kill', text: '击败「陈曜 · 黑曜执行董事」及其亲卫', ids: ['chen', 'cg1', 'cg2'] },
      {
        type: 'interact', text: '在主密钥终端终止「净化协议」', x: 336, y: 0, z: -258.6, r: 4.5, t: 3.4, prompt: '按 F 终止净化协议',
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
    this.hold = null;        // v4.43：坚守目标 { t, obj }
    this.hack = null;        // v4.43：多点破译 { obj, done:[bool] }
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
    try {
      const st = JSON.parse(localStorage.getItem(STORY_SAVE) || 'null') || { unlocked: 0 };
      // v4.43：旧存档（无 v 字段）通关原「终章 · 黑箱核心」时只解锁 6 章；新版原终章即第六章并续写 7~9 章 → 给旧存档补到第 7 章
      if (!st.v && (st.unlocked | 0) === 6) st.unlocked = 7;
      return st;
    } catch (e) { return { unlocked: 0 }; }
  }
  save(st) { try { localStorage.setItem(STORY_SAVE, JSON.stringify(Object.assign({ v: 2 }, st))); } catch (e) {} }
  unlocked() { const st = this.load(); return clamp((st.unlocked | 0), 0, CHAPTERS.length); }   // 已解锁章节数（0 = 未开始）

  /* ───────────── 启停 ───────────── */
  start(chIdx, opts) {
    if (!this.G) return;
    const G = this.G;
    // v4.42：keepPos=true = 章节衔接（不传送）：保留玩家当前位置 / 装备 / 金钱 / 生命，只换章节目标与敌人，自己跑图去下一目标
    const keepPos = !!(opts && opts.keepPos) && !!G.player && !!G.player.alive;
    this.ch = clamp(chIdx | 0, 0, CHAPTERS.length - 1);
    this.active = true; this.endingShown = false; this.sleepT = 0; this.soloDeadT = 0;
    this._clearEnemies(); this.work = null; this.hold = null; this.hack = null; this.dialogue = null; this._pending.length = 0;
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
    this._enterObj(this.objIdx);   // v4.43：进入首个目标（初始化 hold / hack / wave 敌人生成）
    const un = this.unlocked();
    if (this.ch + 1 > un) this.save({ unlocked: this.ch + 1 });
    this.say(this.def.intro);
    this._renderHud(true);
  }

  stop() {
    this.active = false;
    this._clearEnemies(); this.work = null; this.hold = null; this.hack = null; this.dialogue = null; this._pending.length = 0;
    if (this.beacon) this.beacon.visible = false;
    if (this.elHud) this.elHud.classList.remove('on');
    if (this.elDlg) this.elDlg.classList.remove('on');
    if (this.G && this.G.player && this.G.player.stopLootAnim) this.G.player.stopLootAnim();
  }

  /* ───────────── 敌人 ───────────── */
  _spawnChapterEnemies() {
    for (const e of this.def.enemies || []) if (!e.spawnOn && e.wave == null) this._spawnEnemy(e);
  }
  // v4.43：按目标序号生成 wave 增援（waveAt > 0 的由 hold 计时器在坚守过程中触发）
  _spawnWave(idx) {
    for (const e of this.def.enemies || []) {
      if (e.spawnOn || e.wave !== idx) continue;
      if (e.waveAt != null && e.waveAt > 0) continue;
      if (!this.enemies.find(x => x.def.id === e.id)) this._spawnEnemy(e, true);
    }
  }
  // v4.43：进入某个目标时初始化该目标的状态（波次敌人 / hold 计时 / hack 进度）
  _enterObj(idx) {
    const o = this.def && idx < this.def.objectives.length ? this.def.objectives[idx] : null;
    this._spawnWave(idx);
    this.hold = (o && o.type === 'hold') ? { t: 0, obj: o } : null;
    this.hack = (o && o.type === 'hack') ? { obj: o, done: (o.points || []).map(() => false) } : null;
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

  onPlayerDead() { this.soloDeadT = 0; if (this.work) { this.work = null; this.G.player.stopLootAnim && this.G.player.stopLootAnim(); } if (this.hold) this.hold.t = 0; }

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
    this._enterObj(this.objIdx);   // v4.43：进入下一目标（生成 wave 敌人 / 初始化 hold / hack）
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
    G.hud.banner('🏆 《黑箱档案》 · 通关', '感谢游玩 CS3D 故事模式 · 你救出了老猫，击溃了黑曜资本，终止了「净化协议」', 't', 6.0);
    G.sfx && G.sfx.play('win', { vol: 0.9 });
    this.say([
      { who: '陈曜 · 黑曜执行董事', text: '「……黑箱不是某一个人的……你终止的……只是一份协议……」' },
      { who: '夜枭', text: '陈曜倒下了。主密钥的进度条，停在了 4%。' },
      { who: '北辰 · 指挥官', text: '净化协议已终止，全岛的神经接口正在解除锁定。干得漂亮，夜枭。' },
      { who: '老猫', text: '咳咳……夜枭？我就知道你会来。军区那间拘留室，椅子硬得要命。' },
      { who: '夜枭', text: '你欠我一顿饭。北辰，目标已救出，净化协议已终止。' },
      { who: '北辰 · 指挥官', text: '黑曜资本的名单，我们会一个一个查下去。——《黑箱档案》· 完' },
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
    if (o && o.type === 'hack') {
      const i = this._hackAt(o);
      if (i >= 0) return o.points[i].prompt || '按 F 破译终端';
    }
    return '';
  }
  _near(o) {
    const p = this.G.player;
    return Math.hypot(p.pos.x - o.x, p.pos.z - o.z) <= (o.r || 6) && Math.abs(p.pos.y - (o.y || 0)) <= 4.2;
  }
  _nearPt(pt) {
    const p = this.G.player;
    return Math.hypot(p.pos.x - pt.x, p.pos.z - pt.z) <= (pt.r || 3) && Math.abs(p.pos.y - (pt.y || 0)) <= 4.2;
  }
  // v4.43：hack 目标 —— 返回最近的（未破译）节点索引（导航 / HUD 距离用，不要求贴身），无则 -1
  _hackNearest(o, onlyOpen) {
    if (!o || !o.points || !o.points.length) return -1;
    if (!this.hack || this.hack.obj !== o) this.hack = { obj: o, done: o.points.map(() => false) };
    const p = this.G.player; let best = -1, bd = 1e9;
    for (let i = 0; i < o.points.length; i++) {
      if (onlyOpen && this.hack.done[i]) continue;
      const pt = o.points[i];
      const d = Math.hypot(p.pos.x - pt.x, p.pos.z - pt.z);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  // v4.43：hack 目标 —— 玩家贴身范围内（可交互）最近的未破译节点，无则 -1
  _hackAt(o) {
    if (!o || !o.points || !o.points.length) return -1;
    if (!this.hack || this.hack.obj !== o) this.hack = { obj: o, done: o.points.map(() => false) };
    const p = this.G.player; let best = -1, bd = 1e9;
    for (let i = 0; i < o.points.length; i++) {
      if (this.hack.done[i]) continue;
      const pt = o.points[i];
      if (!this._nearPt(pt)) continue;
      const d = Math.hypot(p.pos.x - pt.x, p.pos.z - pt.z);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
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
    if (o && o.type === 'hack') {
      const i = this._hackAt(o);
      if (i >= 0) {
        const pt = o.points[i];
        this.work = { t: 0, dur: pt.t || 1.5, obj: pt, hackIdx: i };
        if (this.G.player.startLootAnim) this.G.player.startLootAnim('search', (pt.t || 1.5) + 0.1);
        this.G.sfx && this.G.sfx.play('click', { vol: 0.6 });
        return true;
      }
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
    // v4.49：开火瞬间再验一次视线 —— 玩家躲到墙/掩体后，子弹打在墙上（有弹着点与曳光），不再隔墙穿人
    if (G.map && G.map.raycast) {
      const tx = p.pos.x, ty = p.pos.y + 1.25, tz = p.pos.z;
      const ddx = tx - mp[0], ddy = ty - mp[1], ddz = tz - mp[2];
      const len = Math.hypot(ddx, ddy, ddz) || 1;
      const wh = G.map.raycast({ x: mp[0], y: mp[1], z: mp[2] }, { x: ddx / len, y: ddy / len, z: ddz / len }, len - 0.3);
      if (wh) {
        if (G.effects && G.effects.tracer) { try { G.effects.tracer(mp, wh.point); } catch (err) {} }
        if (G.effects && G.effects.impact) { try { G.effects.impact(wh.point, wh.normal, wh.mat, 'bullet'); } catch (err) {} }
        return;
      }
    }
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
    // 交互 / 破译进度（v4.43：hack 节点用 _nearPt 判定）
    if (this.work) {
      const w = this.work; w.t += dt;
      const wo = w.obj;
      const ok = w.hackIdx != null ? this._nearPt(wo) : this._near(wo);
      if (!ok) { this.work = null; p.stopLootAnim && p.stopLootAnim(); G.hud.notify('已中断', 'warn'); }
      else if (w.t >= w.dur) {
        this.work = null; p.stopLootAnim && p.stopLootAnim();
        if (w.hackIdx != null && this.hack) {
          this.hack.done[w.hackIdx] = true;
          G.sfx && G.sfx.play('beep', { vol: 0.6 });
          const total = this.hack.done.length, got = this.hack.done.filter(Boolean).length;
          if (wo.label) G.hud.notify(`已破译「${wo.label}」（${got}/${total}）`, 'kill');
          if (got >= total) { this._completeObj(); return; }
          this._renderHud(true);
        } else { this._completeObj(); return; }
      }
    }
    // 当前目标检查
    const o = this.curObj();
    // v4.43：坚守目标（hold）—— 在区域内累计计时，期间按 waveAt 生成分批增援；离开区域则计时清零
    if (o && o.type === 'hold' && !this.work) {
      if (!this.hold || this.hold.obj !== o) this.hold = { t: 0, obj: o };
      for (const e of this.def.enemies || []) {
        if (e.spawnOn || e.wave !== this.objIdx) continue;
        if (e.waveAt != null && e.waveAt > 0 && this.hold.t >= e.waveAt && !this.enemies.find(x => x.def.id === e.id)) this._spawnEnemy(e, true);
      }
      if (this._near(o)) {
        this.hold.t += dt;
        if (this.hold.t >= (o.t || 30)) { this.hold = null; this._completeObj(); return; }
      } else if (this.hold.t > 0.15) {
        this.hold.t = 0; G.hud.notify(o.warn || '已离开坚守区域，进度中断！', 'warn');
      }
    }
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
      // v4.49：视线被墙挡住 → 不隔墙发现玩家，不转身也不开火（等玩家露出墙体再反应）
      if (G.map && G.map.hasLOS && !G.map.hasLOS(rec.x, rec.y + 1.35 * (e.boss ? 1.2 : 1), rec.z, p.pos.x, p.pos.y + 1.25, p.pos.z)) {
        en.cool = Math.max(en.cool, 0.5); en.burst = 0; en.noLos = true; continue;
      }
      en.noLos = false;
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
      if (o2.type === 'goto' || o2.type === 'interact' || o2.type === 'hold') wp = { x: o2.x, y: o2.y || 0, z: o2.z };
      else if (o2.type === 'kill') { const a = this._aliveOf(o2.ids)[0]; if (a) wp = { x: a.rec.x, y: a.rec.y, z: a.rec.z }; }
      else if (o2.type === 'hack') { const i = this._hackNearest(o2, true); if (i >= 0) { const pt = o2.points[i]; wp = { x: pt.x, y: pt.y || 0, z: pt.z }; } }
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
    if (o.type === 'goto' || o.type === 'interact' || o.type === 'hold') return { x: o.x, z: o.z, y: o.y || 0 };
    if (o.type === 'kill') { const a = this._aliveOf(o.ids)[0]; if (a) return { x: a.rec.x, z: a.rec.z, y: a.rec.y }; }
    if (o.type === 'hack') { const i = this._hackNearest(o, true); if (i >= 0) { const pt = o.points[i]; return { x: pt.x, z: pt.z, y: pt.y || 0 }; } }
    return null;
  }

  /* ───────────── 任务面板 ───────────── */
  _renderHud(force) {
    if (!this.elHud) return;
    const p = this.G.player, o = this.curObj();
    let dist = '';
    if (o) {
      let tx = o.x, ty = o.y || 0, tz = o.z, extra = '';
      if (o.type === 'kill') { const a = this._aliveOf(o.ids)[0]; if (a) { tx = a.rec.x; ty = a.rec.y; tz = a.rec.z; } }
      else if (o.type === 'hack') {
        const pts = o.points || []; const i = this._hackNearest(o, true);
        if (i >= 0) { tx = pts[i].x; ty = pts[i].y || 0; tz = pts[i].z; }
        const got = this.hack ? this.hack.done.filter(Boolean).length : 0;
        extra = ` · 已破译 ${got}/${pts.length}`;
      }
      const d = Math.hypot(p.pos.x - tx, p.pos.z - tz), dy = p.pos.y - ty;
      if (o.type === 'hold' && this.hold && this.hold.obj === o) {
        const total = o.t || 30, remain = Math.max(0, Math.ceil(total - this.hold.t));
        dist = d <= (o.r || 6) && Math.abs(dy) <= 4.2 ? `● 坚守中 · 剩余 ${remain}s` : `◈ ${d.toFixed(0)}m · 进入区域后坚守 ${total}s${dy < -4 ? ' · 在下方' : dy > 4 ? ' · 在上方' : ''}`;
      } else {
        dist = (d < 2.5 && Math.abs(dy) < 3 ? '● 已到达' : `◈ ${d.toFixed(0)}m${dy < -4 ? ' · 在下方' : dy > 4 ? ' · 在上方' : ''}`) + extra;
      }
    }
    const hk = this.hack ? this.hack.done.filter(Boolean).length : 0;
    const hd = this.hold ? Math.floor(this.hold.t) : -1;
    const sig = this.ch + '|' + this.objIdx + '|' + this.enemies.filter(e => e.alive).length + '|' + dist + '|' + (this.work ? (this.work.t / this.work.dur).toFixed(1) : '') + '|' + hk + '|' + hd;
    if (!force && sig === this._hudSig) return;
    this._hudSig = sig;
    const rows = this.def.objectives.map((ob, i) => {
      const st = i < this.objIdx ? 'done' : i === this.objIdx ? 'cur' : 'todo';
      return `<li class="${st}"><i>${st === 'done' ? '✓' : st === 'cur' ? '▸' : '○'}</i><span>${ob.text}</span></li>`;
    }).join('');
    let pct = -1;
    if (this.work) pct = Math.min(100, (this.work.t / this.work.dur) * 100);
    else if (this.hold && o && o.type === 'hold' && this.hold.obj === o) pct = Math.min(100, (this.hold.t / (o.t || 30)) * 100);
    const wb = pct >= 0 ? `<div class="sp-prog"><i style="width:${pct.toFixed(0)}%"></i></div>` : '';
    this.elHud.innerHTML = `<div class="sp-head"><span class="sp-tag">📖 故事模式</span><b>${this.def.title}</b><span class="sp-sub">${this.def.sub || ''}</span></div>
      <ul class="sp-objs">${rows}</ul>
      <div class="sp-foot2"><span class="sp-dist">${dist}</span><span class="sp-ch">${this.ch + 1}/${CHAPTERS.length} 章</span></div>${wb}`;
  }
}