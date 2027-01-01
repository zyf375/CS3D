// v4.48：城市逻辑 2.0 · NPC 职业交互系统（npcinteract.js）
// ── 设计目标 ─────────────────────────────────────────────────────────────
// 城里每个职业不再都是「打开同一个货摊」：按身份归到 28 种职业原型，各有 2~4 个专属互动：
//   · 餐饮摊主：点招牌小吃 / 加料版 / 聊生意（回血 + 咖啡因 / 再生 buff、交情 +）
//   · 乞丐：施舍 / 打听城里消息（真实情报：空投、T 产业、通缉）/ 听故事
//   · 民警交警：自首缴罚（清通缉）/ 查询通缉 / 请求巡警支援（copbuddy.ctBackup）/ 治安情报
//   · 医护：紧急处理（回血 + 清负面状态）/ 免费体检；药师：咨询用药 / 配解毒剂 / 买止痛药
//   · 机修师：修车（修最近载具耐久、灭火，按耐久收费）/ 检查车况 / 聊行情
//   · 工程师/学者：情报分析（扫描附近武装人员）/ 听他讲讲；交通协管/市民：问路（最近地标 + 方位距离）
//   · 厨师：例汤 / 员工餐；快递/网管/银行/志愿者/彩票/邮政：各自的小服务
//   · 外卖骑手/司机/学生/运动员/遛狗人/街头艺人/擦鞋/算卦/画师/摄影师/卖报人 …… 全部独立动作
// 城市动态情报一律读取真实游戏状态（地铁列车位置、空投、T 产业、通缉星数、最近地标），不是写死台词。
// 交互面板（#npc-panel）复用交易面板的视觉语言，底部保留「交易 / 货摊」「招呼上车」入口，不破坏 v4.13 玩法。
import { ITEMS } from './items.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const DIRS8 = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
const SUBWAY_STOPS = { z: ['北端折返线', '北站', '中央站', '南站', '南端折返线'], x: ['西端折返线', '西站', '中央站', '东站', '东端折返线'] };

/* ══════════════ 28 种职业原型 ══════════════ */
export const NPC_ARCH = {
  foodstall: { name: '餐饮摊主', emoji: '🥞', tag: '街头烟火', prompt: '点份小吃 / 聊生意', greet: ['要加蛋还是加肠？现做的！', '趁热吃，凉了就不香了。', '刚出锅，来一份？'] },
  vendor:    { name: '文艺摊主', emoji: '🌷', tag: '花 · 书 · 纪念品', prompt: '看看小玩意 / 聊两句', greet: ['随便看，不买也不要紧。', '今早刚到的新货，挑挑看？', '这城里难得有人肯停下来看一眼。'] },
  beggar:    { name: '街头乞丐', emoji: '🙏', tag: '街头百事通', prompt: '施舍 / 打听消息', greet: ['行行好……赏口饭吃吧。', '这城里的事，我比谁都清楚。', '好心的，停一停……'] },
  busker:    { name: '街头艺人', emoji: '🎸', tag: '卖唱点歌', prompt: '点首歌 / 打赏', greet: ['想听什么？点一首吧。', '音乐无价，打赏随缘。', '路过的朋友，停两分钟听完这首歌。'] },
  shoeshine: { name: '擦鞋匠', emoji: '👞', tag: '两分钟锃亮', prompt: '擦鞋 / 聊两句', greet: ['擦鞋不？两分钟锃亮。', '鞋亮人也精神！', '站累了就坐这儿，鞋交给我。'] },
  news:      { name: '卖报人', emoji: '📰', tag: '今日头条', prompt: '买份报 / 看头条', greet: ['号外号外！今天的头条看看？', '两块一份，全城最新消息！', '头条天天有，今天特别多。'] },
  fortune:   { name: '算命先生', emoji: '🔮', tag: '铁口直断', prompt: '算一卦 / 聊两句', greet: ['这位施主，我看你印堂发亮。', '看相、算命、测字，不准不要钱。', '来来来，坐下听我一句。'] },
  painter:   { name: '人像画师', emoji: '🖼', tag: '十分钟速写', prompt: '画一张 / 聊两句', greet: ['坐这儿别动，十分钟就好。', '画一张带走？比照片有味道。', '铅笔削好了，就等你坐。'] },
  photo:     { name: '街头摄影师', emoji: '📷', tag: '立拍立取', prompt: '拍一张 / 聊两句', greet: ['拍张照吗？立等可取。', '笑一个，这个角度正好。', '今天光线不错，来一张？'] },
  warden:    { name: '交通协管员', emoji: '🚦', tag: '路口活地图', prompt: '问路 / 喝口热水', greet: ['红灯停、绿灯行！', '过马路注意左右来车。', '这路口我守了八年，哪条路都熟。'] },
  courier:   { name: '外卖骑手', emoji: '🛵', tag: '全城跑腿王', prompt: '问路况 / 买瓶水', greet: ['单子还没来，先歇会儿。', '跑了一天，哪条路堵我门儿清。', '等单间隙，聊两句？'] },
  dogwalker: { name: '遛狗人', emoji: '🐕', tag: '毛孩子家长', prompt: '撸两下狗 / 问路', greet: ['它不咬人，随便摸！', '别怕，它比我还热情。', '出来遛弯呢？摸摸它吧。'] },
  police:    { name: '民警 / 交警', emoji: '🚔', tag: '治安 · 通缉 · 支援', prompt: '治安咨询 / 自首缴罚', greet: ['警察办案，闲杂人等回避——开个玩笑。', '有事找警察，没事别惹事。', '这片的治安归我管。'] },
  soldier:   { name: '军人', emoji: '🎖', tag: '军粮 · 军情', prompt: '领口粮 / 打听军情', greet: ['同志，辛苦了。', '军务在身，长话短说。', '站直了说话！……放松点。'] },
  guard:     { name: '保安', emoji: '🛡', tag: '监控 · 巡逻', prompt: '调看监控 / 问路', greet: ['这里我值守，有事说事。', '监控室就在后面，有事可以看录像。', '巡逻呢，别挡道。'] },
  medic:     { name: '医护人员', emoji: '⚕', tag: '急救 · 体检', prompt: '紧急处理 / 免费体检', greet: ['哪里不舒服？先坐下。', '命只有一条，别硬扛。', '受伤了就过来，我给你看看。'] },
  pharmacist:{ name: '药师', emoji: '💊', tag: '用药咨询 · 配药', prompt: '咨询用药 / 配药', greet: ['吃什么药，先问我。', '对症下药，别乱吃。', '药不能乱吃，钱也不能乱花。'] },
  scholar:   { name: '学者 / 工程师', emoji: '🛰', tag: '情报分析 · 讲解', prompt: '情报分析 / 听他讲讲', greet: ['数据不会骗人，人会。', '想了解这座城市？我可以说上三天。', '刚做完一组观测，正好歇口气。'] },
  mechanic:  { name: '机修师', emoji: '🔧', tag: '修车 · 车况检查', prompt: '修车 / 检查车况', greet: ['车有毛病？开过来我看看。', '扳手在手，没有修不好的车。', '别等抛锚了才想起我。'] },
  chef:      { name: '厨师', emoji: '👨‍🍳', tag: '例汤 · 员工餐', prompt: '尝例汤 / 点员工餐', greet: ['后厨正忙着呢，饿了吧？', '例汤刚熬好，来一碗？', '灶上还热着，坐吧。'] },
  clerk:     { name: '店员 / 柜员', emoji: '🧾', tag: '店内服务 · 指路', prompt: '咨询 / 问路', greet: ['欢迎光临，随便看看。', '需要什么帮忙吗？', '有需要随时叫我。'] },
  postal:    { name: '邮政员', emoji: '✉', tag: '寄信 · 包裹', prompt: '寄明信片 / 查包裹', greet: ['寄信还是取件？', '慢递不快，但一定会到。', '信封邮票都备好了。'] },
  fitness:   { name: '运动员 / 教练', emoji: '🏃', tag: '训练 · 拉伸', prompt: '跟练一组 / 拉伸放松', greet: ['练不练？别光站着看。', '身体是革命的本钱！', '来都来了，拉个伸再走。'] },
  student:   { name: '学生', emoji: '🎒', tag: '零食 · 校园八卦', prompt: '分点零食 / 听八卦', greet: ['放学啦？你也出来逛？', '我攒了好久的零花钱……', '要不要听个八卦？'] },
  driver:    { name: '司机', emoji: '🚖', tag: '路况活地图', prompt: '问路况 / 聊两句', greet: ['去哪？哦你问路啊。', '这城里的路我闭着眼都认识。', '车停这儿歇口气。'] },
  worker:    { name: '工人 / 外勤', emoji: '👷', tag: '问路 · 聊行情', prompt: '问路 / 聊行情', greet: ['干了一天活，歇口气。', '找路？问我就对了。', '城里哪儿在施工我门儿清。'] },
  citizen:   { name: '市民', emoji: '🗣', tag: '闲聊 · 问路', prompt: '打个招呼 / 聊城市', greet: ['你好啊，今天天气不错。', '这城里每天都有新鲜事。', '散步呢？慢慢逛。'] },
  lottery:   { name: '彩票店主', emoji: '🎟', tag: '买一注试试手气', prompt: '买注彩票 / 聊两句', greet: ['两块钱一注，中了会所嫩模！', '今天手气怎么样？来一注？', '运气这东西，谁说得准呢。'] },
  netbar:    { name: '网管', emoji: '🖥', tag: '上机歇脚', prompt: '上机歇会儿 / 聊两句', greet: ['机子空着呢，上不上？', '包夜便宜，先歇会儿也行。', '外面跑累了？里面有空调。'] },
};

/* 街头职业（streetfolk job）→ 职业原型 */
const JOB_ARCH = {
  jianbing: 'foodstall', bbq: 'foodstall', tea: 'foodstall', fruit: 'foodstall',
  flower: 'vendor', books: 'vendor', souvenir: 'vendor',
  beggar: 'beggar', busker: 'busker', shoeshine: 'shoeshine', news: 'news', fortune: 'fortune',
  painter: 'painter', photo: 'photo', warden: 'warden', courier: 'courier', dogwalker: 'dogwalker',
};

/* 摊位招牌食物 / 招牌互动 */
const STALL_FOOD = {
  jianbing: { food: '煎饼果子', cost: 10, heal: 22, buff: 'coffee', bt: 10, line: '面糊刚磨的，脆饼现炸！' },
  bbq:      { food: '炭火烤串', cost: 12, heal: 18, buff: 'regen', bt: 6,  line: '要辣不？刚上炉的！' },
  tea:      { food: '手打柠檬茶', cost: 8,  heal: 12, buff: 'coffee', bt: 15, line: '少冰还是去冰？暴打柠檬！' },
  fruit:    { food: '现切水果盒', cost: 9,  heal: 16, buff: 'regen', bt: 8,  line: '今早刚到的货，包甜！' },
};
const FOOD_FALLBACK = { food: '招牌小吃', cost: 10, heal: 18, buff: 'coffee', bt: 10, line: '现做的，趁热吃！' };

const LINES = {
  thanks: ['行行好……谢谢好心人！', '好人有好报，菩萨保佑你。', '终于能买个热馒头了……谢谢你。', '你是个好人，我记得你。'],
  stories: [
    '我以前也在写字楼上班，后来公司倒了，房子也没了……',
    '听说城北那个地铁口，半夜总有西装革履的人进进出出。',
    '别看我这样，这城里哪条巷子通哪，我门儿清。',
    '有钱人的狗都比我有牌面，你说这世道。',
    '前天有个穿风衣的在垃圾桶边放了包东西，我没敢动。',
  ],
  buskerSongs: ['《霓虹下的旧梦》', '《海风与末班地铁》', '《给未来的自己》', '《不再回头》', '《凌晨四点的便利店》'],
  buskerAfter: ['这首歌送给打赏的朋友！', '谢谢老板！下一首送给你。', '有钱捧个钱场，没钱捧个人场——谢谢！'],
  fortune: ['你印堂发亮，今日必有一桩横财……也可能是一顿打。', '让我掐指一算——嗯，你最近要小心背后的人。', '卦象说：宜动不宜静，往有水的地方走。', '缘分到了，这枚平安符赠你了。', '你命里缺一样东西——缺钱，多赚点吧。'],
  painter: ['别动，十分钟就好！', '画好了——比本人帅一点，收钱。', '你这轮廓，画出来很有故事。'],
  photo: ['笑一个！三、二、一——咔嚓！', '立等可取，拍得不错吧？', '这角度绝了，拿去当头像。'],
  shine: ['坐好，鞋给我——两分钟锃亮。', '擦好了，亮得能照出人影！', '鞋亮了，走路都带风。'],
  wardenWater: ['谢谢同志！站一上午嗓子都冒烟了。', '最近路口车多，过马路看信号灯！', '喝口热水歇歇，这路口我盯着。'],
  dog: ['它摇着尾巴往你手心里钻，心情瞬间好了起来！', '狗狗眯起眼睛一脸享受，你也被治愈了。', '它转了三圈才让你摸，看来挺喜欢你。'],
  guard: ['巡逻没白巡，一切正常。', '最近夜里不太平，门窗都锁好。', '有情况第一时间按 F 找我。'],
  scholarLore: ['这座城的排水系统是我导师那辈人设计的，几十年没淹过。', '地铁 1 号线纵贯南北，2 号线横穿东西，中央站是十字换乘。', '夜里天上的航标灯，每一盏都对应一栋异形建筑。', '数据能测出风和潮汐，却测不出人心。'],
  teacherLore: ['把这城市当作一本教科书，每一条街都是一个章节。', '不懂就问，问了才懂，这就是学习的全部秘密。', '读书不是为了考试，是为了看懂这世界怎么运转。'],
  atcLore: ['今晚进港航班排得很满，塔台一刻都不能走神。', '高架桥上的车流每小时一起伏，像呼吸一样。', '每一个灯光信号背后，都是一条人命。'],
  chefSoup: ['例汤刚熬好，趁热喝！', '加了点当归，喝完浑身热乎。', '别客气，后厨还有一锅。'],
  driver: ['这城里的路我闭着眼都认识，高架下桥第三个口最堵。', '要坐地铁就去附近的地铁口，下到 B2 才上得了车。', '晚上十点以后，环街一带车少好走。'],
  worker: ['今天又搬了一天砖，工钱还没结。', '城东那片工地最近夜里也在赶工。', '干我们这行的，最懂哪条路好走。'],
  student: ['听说下周要月考，你复习了吗？', '校门口小卖部的辣条涨价了！', '以后我要造比这城更高的楼。', '体育老师今天又“生病”了。'],
};

export class NpcInteractSystem {
  constructor({ player, hud, sfx, items, map, npcs, trade, police, vehicles }) {
    this.player = player; this.hud = hud; this.sfx = sfx; this.items = items; this.map = map;
    this.npcs = npcs; this.trade = trade; this.police = police; this.vehicles = vehicles || null;
    this.terror = null; this.copbuddy = null; this.vehdmg = null; this.citylife = null; this.remote = null;   // main.js 后置注入
    this.isOpen = false; this.npc = null; this.arch = 'citizen'; this.actions = []; this.log = [];
    this.t = 0; this.onClose = null;
    this.ARCH = NPC_ARCH;
    this._ambT = 2.0; this._liveAcc = 0; this._lastSpoke = -99;
    this._dom();
    // 捕获阶段：面板打开时 ESC / F 关闭，并屏蔽会触发其他界面的按键
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Escape' || e.code === 'KeyF' || e.code === 'KeyE') { e.preventDefault(); e.stopPropagation(); this.close(); return; }
      if (['KeyB', 'KeyI', 'KeyH', 'KeyZ', 'KeyK', 'KeyJ', 'KeyX', 'KeyG', 'KeyT', 'KeyC', 'KeyR', 'Space'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  }

  /* ══════════════ 职业归类 ══════════════ */
  archOf(n) {
    if (!n) return 'citizen';
    if (n.job && JOB_ARCH[n.job]) return JOB_ARCH[n.job];
    if (n._arch) return n._arch;
    const r = String(n.role || '');
    let a = 'citizen';
    if (/彩票/.test(r)) a = 'lottery';
    else if (/网管/.test(r)) a = 'netbar';
    else if (/民警|警察|交警|协勤|治安|巡逻|执法|警官/.test(r)) a = 'police';
    else if (/士兵|军人|军官|战士|通信兵|军需/.test(r)) a = 'soldier';
    else if (/保安|安保|警卫|门卫|特勤/.test(r)) a = 'guard';
    else if (/药师|药房/.test(r)) a = 'pharmacist';
    else if (/医生|大夫|护士|医护|急救员|急诊|兽医|急救/.test(r)) a = 'medic';
    else if (/研究|科学|实验|工程师|技术员|空管|管制员|讲解员|教师|老师|教授|图书|化验|航天|气象/.test(r)) a = 'scholar';
    else if (/司机|出租车|货车|吊车|班车/.test(r)) a = 'driver';   // 先于机修判定：「等修车的司机」是司机不是修车师傅
    else if (/修车|维修|技工|农机|水电工|电工|焊工|修网|抢修|五金|学徒/.test(r)) a = 'mechanic';
    else if (/邮递员|邮政|军邮/.test(r)) a = 'postal';
    else if (/厨师|大师傅|下面师傅|爆炒|打饭|食堂|烹饪|面点|咖啡师|面包师|烘焙|甜品师|阿婆老板/.test(r)) a = 'chef';
    else if (/服务员|收银|理货|售货|营业|导购|销售|柜员|银行|前台|接待|店主|老板|站长|营业员|志愿者|售票|票务|管理员|大堂经理/.test(r)) a = 'clerk';
    else if (/运动员|教练|救生|冲浪|潜水|健身|球员/.test(r)) a = 'fitness';
    else if (/学生|青年|少年/.test(r)) a = 'student';
    else if (/工人|装修|瓦工|包工头|搬运|装卸|地勤|渔民|船工|采石|矿工|护林|园艺|养护|运维|巡检|分拣|快递|骑手|外卖|跑腿|港口|农户|农民|清洁|保洁|洗碗|杂工|水手|船员|船长/.test(r)) a = 'worker';
    else if (/摊主|摊贩|摊/.test(r)) a = 'foodstall';
    n._arch = a;
    return a;
  }

  st(n) { if (!n.ix) n.ix = { cd: {}, flags: {}, rep: 0, ambT: -99, greetN: 0 }; return n.ix; }
  _pick(n, arr, salt = 0) { return arr[hashStr(String(n.id || n.role || 'n') + '|' + salt) % arr.length]; }

  /* ══════════════ 职业化交互提示（npc.js promptOf 委托） ══════════════ */
  promptOf(n) {
    if (!n) return '';
    const arch = this.archOf(n), A = NPC_ARCH[arch] || NPC_ARCH.citizen;
    if (n.ride) return `💬 敲车窗与 ${n.role || '路人'} 交易（F）`;
    let hint = A.prompt;
    if (arch === 'police' && this.police && this.police.wanted > 0) hint = `自首缴罚 $${this._fine()} / 治安咨询`;
    if (arch === 'mechanic') { const v = this._nearestVeh(14); if (v && v.dmg && v.dmg.hp < v.dmg.hpMax && !v.dmg.dead) hint = `修车 $${this._repairCost(v)} / 检查车况`; }
    if (arch === 'medic' && this.player && this.player.hp < 100) hint = `紧急处理 $30 / 免费体检`;
    return `${A.emoji} 与${n.role || '路人'}交谈 · ${hint}（F）`;
  }

  /* ══════════════ 面板 DOM ══════════════ */
  _dom() {
    const el = document.createElement('div');
    el.id = 'npc-panel'; el.className = 'hidden';
    el.innerHTML = `
      <div class="tr-head">
        <div class="tr-who"><span class="tr-emoji" id="ni-emoji">🙂</span><div><b id="ni-name">NPC</b><em id="ni-role">职业</em></div></div>
        <div class="tr-chips">
          <span class="tr-chip" id="ni-tag">职业标签</span>
          <span class="tr-chip" id="ni-rel">交情</span>
          <span class="tr-chip tr-mine" id="ni-money">💵 你 $0</span>
        </div>
        <button type="button" id="ni-close" title="关闭（ESC / F）">✕ ESC</button>
      </div>
      <div class="tr-desc" id="ni-quote"></div>
      <div class="ni-grid" id="ni-actions"></div>
      <div class="ni-foot">
        <button type="button" id="ni-trade" class="tr-invite on">🛒 交易 / 货摊</button>
        <button type="button" id="ni-invite" class="tr-invite">🚗 招呼上车</button>
        <span class="tr-hint" id="ni-hint"></span>
      </div>
      <div class="ni-log" id="ni-log"></div>`;
    document.body.appendChild(el);
    this.el = {
      root: el, emoji: el.querySelector('#ni-emoji'), name: el.querySelector('#ni-name'), role: el.querySelector('#ni-role'),
      tag: el.querySelector('#ni-tag'), rel: el.querySelector('#ni-rel'), money: el.querySelector('#ni-money'),
      quote: el.querySelector('#ni-quote'), actions: el.querySelector('#ni-actions'), hint: el.querySelector('#ni-hint'),
      trade: el.querySelector('#ni-trade'), invite: el.querySelector('#ni-invite'), log: el.querySelector('#ni-log'),
    };
    el.addEventListener('click', (ev) => {
      const t = ev.target;
      if (t.closest('#ni-close')) { this.close(); return; }
      const b = t.closest('.ni-btn'); if (b) { this._act(parseInt(b.dataset.i, 10)); return; }
      if (t.closest('#ni-trade')) { this._openTrade(); return; }
      if (t.closest('#ni-invite')) { this._invite(); return; }
    });
  }

  open(n) {
    if (!n || !n.r || !n.r.alive) return false;
    if (this.trade && this.trade.isOpen) this.trade.close();
    if (this.hud && this.hud.closeBuy) this.hud.closeBuy();
    this.npc = n; this.isOpen = true; this.log = [];
    const a = this.archOf(n); this.arch = a; this._arch = a;
    if (!n.interactCount) n.interactCount = 0;
    this.el.root.classList.remove('hidden');
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    this.sfx.play('click', { vol: 0.55 });
    this.render();
    return true;
  }

  close(silent = false) {
    if (!this.isOpen) return;
    this.isOpen = false; this.el.root.classList.add('hidden');
    this.npc = null;
    if (!silent) { this.sfx.play('click', { vol: 0.4 }); if (this.onClose) this.onClose(); }
  }

  _openTrade() {
    const n = this.npc; if (!n || !this.trade) return;
    this.close(true);
    this.trade.open(n);
  }

  _invite() {
    const n = this.npc; if (!n) return;
    if (n.ride) { if (this.trade && this.trade.onDismount) this.trade.onDismount(n); }
    else if (n.noRide) { this.sfx.play('deny', { vol: 0.55 }); this._say(n, `${n.role || '他'}走不开，还要看摊呢。`, 'warn'); return; }
    else if (this.trade && this.trade.onInvite) this.trade.onInvite(n);
    else if (this.npcs && this.npcs.inviteToVehicle) { const r = this.npcs.inviteToVehicle(n); if (!r.ok) this._say(n, r.why, 'warn'); }
    this.render();
  }

  /* ══════════════ 城市动态情报工具（读取真实游戏状态） ══════════════ */
  _dirName(dx, dz) {
    const ang = Math.atan2(dx, -dz);   // 0 = 北(-z)，顺时针
    const seg = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
    return DIRS8[seg];
  }
  _fine() { const w = (this.police && this.police.wanted) || 0; return Math.max(100, w * 120); }
  _subwayLine() {
    const trs = this.map && this.map.subway && this.map.subway.trains;
    if (!trs || !trs.length) return '🚇 地下铁道还没开通呢。';
    const parts = trs.slice(0, 2).map((tr) => {
      const line = tr.axis === 'z' ? '1 号线（南北）' : '2 号线（东西）';
      const names = SUBWAY_STOPS[tr.axis] || [];
      const nm = names[tr.next] || '下一站';
      if (tr.moving) { const dist = Math.abs((tr.stops[tr.next] || 0) - tr.s); const eta = Math.max(1, Math.round(dist / 11)); return `${line}正开往「${nm}」，约 ${eta} 秒到站`; }
      return `${line}正停靠「${names[tr.i] || nm}」，${tr.dwell > 0 ? Math.ceil(tr.dwell) + ' 秒后发车' : '即将发车'}`;
    });
    return '🚇 ' + parts.join('；') + '。';
  }
  _places() {
    const list = [];
    for (const sp of (this.map.servicePoints || [])) list.push({ name: sp.name, x: sp.x, z: sp.z });
    const ks = this.map.underground && this.map.underground.kiosks;
    if (ks) for (const k of ks) list.push({ name: k.name, x: k.cx, z: k.cz });
    return list;
  }
  _nearestPlace(minD = 6) {
    const p = this.player && this.player.pos; if (!p) return null;
    let best = null, bd = 1e9;
    for (const sp of this._places()) {
      const dx = sp.x - p.x, dz = sp.z - p.z, d = Math.hypot(dx, dz);
      if (d < minD || d >= bd) continue;
      bd = d; best = { name: sp.name, dist: d, dir: this._dirName(dx, dz), dx, dz };
    }
    return best;
  }
  _wayLine() {
    const q = this._nearestPlace(4);
    if (!q) return '这附近我也不太熟，往大路走总能碰到人。';
    return `🧭 问路：最近的「${q.name}」在你${q.dir}边，约 ${Math.round(q.dist)} 米，直走就到。`;
  }
  _intelLine() {
    const p = this.player.pos, out = [];
    const T = this.terror;
    if (T && T.enabled) {
      const drop = (T.drops || []).find((d) => !d.opened);
      if (drop) { const dx = drop.x - p.x, dz = drop.z - p.z; out.push(`城外有个军火空投没被捡走，在${this._dirName(dx, dz)}边约 ${Math.round(Math.hypot(dx, dz))} 米`); }
      const inds = T.industries || [];
      if (inds.length) {
        const down = inds.find((i) => i.down);
        let ni = null, nd = 1e9;
        for (const i of inds) { const d = Math.hypot(i.x - p.x, i.z - p.z); if (d < nd) { nd = d; ni = i; } }
        if (down) out.push(`「${down.name}」瘫痪了，这会儿没人守，正是下手的好时机`);
        else if (ni) out.push(`「${ni.name}」最近多了不少生面孔，在${this._dirName(ni.x - p.x, ni.z - p.z)}边约 ${Math.round(nd)} 米`);
      }
    } else out.push('黑帮最近消停，倒是城里的箱子和保险柜值得翻翻');
    const w = (this.police && this.police.wanted) || 0;
    out.push(w > 0 ? `警察正 ★${w} 通缉你，路口多双眼睛` : '今天巡逻不算密，干点小事没人管');
    return '🕵 打听消息：' + out.join('；') + '。';
  }
  _hostiles(maxD = 80) {
    const p = this.player, out = [];
    const myTeam = p.team || (this.hud && this.hud.myTeam) || 'T';
    const rm = this.remote;
    if (rm && rm.players) {
      for (const r of rm.players.values()) {
        if (!r || !r.alive || r.npc || r.cop || r.dummyHome) continue;   // 排除市民 / 警员 / 靶场假人
        if (r.info && r.info.team === myTeam) continue;
        const dx = r.x - p.pos.x, dz = r.z - p.pos.z, d = Math.hypot(dx, dz);
        if (d <= maxD) out.push({ x: r.x, z: r.z, d, dx, dz, name: (r.info && r.info.name) || '武装人员' });
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }
  _scanLine() {
    const hs = this._hostiles(80);
    if (!hs.length) return '📡 监控扫描：附近 80 米内没有发现可疑武装人员，一切正常。';
    const n0 = hs[0];
    return `📡 监控扫描：发现 ${hs.length} 名可疑武装人员，最近的在${this._dirName(n0.dx, n0.dz)}边约 ${Math.round(n0.d)} 米（${n0.name}）。`;
  }
  _fortune(n) {
    const w = (this.police && this.police.wanted) || 0;
    if (w > 0) return '卦象带煞：官星缠身，宜暂避风头，莫在街口招摇。';
    if (this.terror && this.terror.enabled && (this.terror.drops || []).some((d) => !d.opened)) return '天降横财之象——城外有「空投」，但财中带火，取之要快。';
    if (this.terror && this.terror.enabled && (this.terror.industries || []).some((i) => i.down)) return '卦象有隙：有人趁乱改运，产业有破绽，可趁虚而入。';
    const msgs = LINES.fortune;
    return msgs[hashStr(String(n.id) + '|' + Math.floor(this.t / 30)) % msgs.length];
  }
  _loreLine(n) {
    const r = String(n.role || '');
    if (/讲解员|图书|管理/.test(r)) return '📖 ' + rnd(LINES.scholarLore);
    if (/教师|老师|教授/.test(r)) return '📚 ' + rnd(LINES.teacherLore);
    if (/空管|管制员/.test(r)) return '🛫 ' + rnd(LINES.atcLore);
    return '🛰 ' + rnd(LINES.scholarLore);
  }
  _cityTalk() {
    const w = (this.police && this.police.wanted) || 0;
    if (w >= 3) return '满城警笛响成一片，听说全城都在通缉一个要犯……';
    if (w > 0) return '刚才路口过去好几辆警车，是不是出什么事了？';
    const p = this.player;
    if (p.inVehicle) return '开着车逛呢？环街那边可别超速，协管员盯得紧。';
    const sub = this.map && this.map.subway && this.map.subway.trains ? rnd(['地铁又到站了，地下比地面还热闹。', '听说坐地铁下到 B2 中央站能换乘两条线。']) : '这城里什么都有，就是什么都贵。';
    return sub;
  }
  _nearestVeh(maxD = 14) {
    const vs = (this.vehicles && this.vehicles.vehicles) || [];
    const p = this.player && this.player.pos; if (!p) return null;
    let best = null, bd = maxD * maxD;
    for (const v of vs) {
      if (!v || !v.rb || v.heli) continue;
      if (this.vehicles._isRemote && this.vehicles._isRemote(v)) continue;
      const t = v.rb.translation(); const dx = t.x - p.x, dz = t.z - p.z; const d2 = dx * dx + dz * dz;
      if (d2 < bd && Math.abs(t.y - p.y) < 6) { bd = d2; best = v; }
    }
    return best;
  }
  _repairCost(v) { const d = v && v.dmg; if (!d) return 0; return Math.max(20, Math.ceil((d.hpMax - d.hp) * 0.3)); }

  /* ══════════════ 奖励 / 扣费小工具 ══════════════ */
  _pay(cost) {
    if (cost > 0 && this.player.money < cost) return false;
    if (cost > 0) this.player.payMoney(cost);
    return true;
  }
  _give(n, id, cnt = 1) {
    const d = ITEMS[id]; if (!d) return false;
    const inv = this.items && this.items.inv; if (!inv) return false;
    if (!inv.canFit(id, 1)) return false;
    inv.add(id, cnt); if (inv.emit) inv.emit();
    return true;
  }
  _heal(hp) {
    const p = this.player; if (hp <= 0 || p.hp >= 100) return 0;
    const h = Math.min(hp, 100 - p.hp);
    if (p.applyHeal) p.applyHeal(h, 0); else p.hp = Math.min(100, p.hp + h);
    if (this.effects && this.effects.healPuff) { try { this.effects.healPuff(p.pos); } catch (e) {} }
    return h;
  }
  _buff(id, dur) { const p = this.player; if (p.addStatus) p.addStatus(id, dur, { silent: true }); }
  _rep(n, k = 1) {
    const td = this.trade && this.trade.ensure ? this.trade.ensure(n) : null;
    if (td) td.rep = Math.min(20, (td.rep || 0) + k);
    const s = this.st(n); s.rep = (s.rep || 0) + k;
    return td ? td.rep : s.rep;
  }
  _repLabel(n) { const td = this.trade && this.trade.ensure ? this.trade.ensure(n) : null; const rep = td ? td.rep : (this.st(n).rep || 0); return this.trade && this.trade.repLabel ? this.trade.repLabel(rep) : `Lv.${Math.min(4, 1 + Math.floor(rep / 3))}`; }

  /* ══════════════ 各职业动作表 ══════════════ */
  actionsFor(n) {
    const arch = this.archOf(n), s = this.st(n), A = [];
    const ARCH = NPC_ARCH[arch] || NPC_ARCH.citizen;
    const P = (id, ico, label, sub, cost, cd, run) => A.push({ id, ico, label, sub, cost, cd, run });
    const free = 0;
    const role = String(n.role || '');

    switch (arch) {
      case 'foodstall': {
        const F = STALL_FOOD[n.job] || FOOD_FALLBACK;
        P('eat', '🍽', `来一份${F.food} · $${F.cost}`, '回血 + 小 buff · 交情 +1', F.cost, 25, () => {
          const p = this.player;
          if (p.hp >= 100 && !p.hasStatus('coffee') && !p.hasStatus('regen')) return { ok: false, say: '看你气色不错，留着肚子下次再来！' };
          if (!this._pay(F.cost)) return { ok: false, say: '钱不够呀，最便宜的一份也要 $' + F.cost + '。' };
          const h = this._heal(F.heal); this._buff(F.buff, F.bt); this._rep(n, 1);
          const bt = F.buff === 'coffee' ? `咖啡因 ${F.bt} 秒（移速 +12%）` : `再生 ${F.bt} 秒（每秒 +2 生命）`;
          return { ok: true, say: `「${F.line}」${F.food}下肚：+${h} 生命 · ${bt} · 交情 +1。`, tone: 'kill' };
        });
        P('extra', '🍳', `加料版${F.food} · $${F.cost + 6}`, '回血更多 + buff 更久 · 交情 +2', F.cost + 6, 40, () => {
          if (this.player.hp >= 100 && !this.player.hasStatus('coffee') && !this.player.hasStatus('regen')) return { ok: false, say: '你看起来一点不饿，别浪费粮食。' };
          if (!this._pay(F.cost + 6)) return { ok: false, say: `钱不够，加料版要 $${F.cost + 6}。` };
          const h = this._heal(35); this._buff('regen', 6); this._buff(F.buff, F.bt); this._rep(n, 2);
          return { ok: true, say: `「加蛋加肠加满！」一大份${F.food}：+${h} 生命 · 再生 6 秒 · 交情 +2。`, tone: 'kill' };
        });
        P('chat', '💬', '聊两句生意', '免费 · 看看今天客流', free, 15, () => {
          const t = this._cityTalk();
          return { ok: true, say: `「今天地段不错，就是城管偶尔来转。」${t}`, tone: 'info' };
        });
        break;
      }
      case 'vendor': {
        const perk = n.job === 'flower' ? ['🌷', '闻闻花香', '花香让人放松（咖啡因 12 秒）'] : n.job === 'books' ? ['📖', '翻两页旧书', '书香静心（咖啡因 12 秒）'] : ['🎁', '挑张明信片', '看看风景（咖啡因 12 秒）'];
        P('perk', perk[0], perk[1], '免费 · 心情 + 交情 +1', free, 40, () => {
          this._buff('coffee', 12); this._rep(n, 1);
          return { ok: true, say: `「${rnd(ARCH.greet)}」${perk[2]}，交情 +1。`, tone: 'kill' };
        });
        P('chat', '💬', '聊两句', '免费 · 街头见闻', free, 18, () => ({ ok: true, say: `「${rnd(LINES.stories)}」`, tone: 'info' }));
        break;
      }
      case 'beggar': {
        P('alms', '🙏', '施舍 $20', '交情 +3 · 首次回赠铜板', 20, 6, () => {
          if (!this._pay(20)) return { ok: false, say: '……没钱也没关系，心意领了。' };
          const td = this.trade && this.trade.ensure ? this.trade.ensure(n) : null;
          if (td) { td.rep = Math.min(20, (td.rep || 0) + 3); td.cash = Math.min(15000, (td.cash || 0) + 20); }
          this.st(n).rep += 3;
          let got = '';
          if (!s.flags.gift) { if (this._give(n, 'copper_coin', 1)) { s.flags.gift = true; got = ' · 他硬塞给你一枚旧铜板'; } }
          return { ok: true, say: `「${rnd(LINES.thanks)}」（-$${20} · 交情 +3${got}）`, tone: 'kill' };
        });
        P('intel', '🕵', '打听城里消息', '免费 · 空投 / T 产业 / 通缉', free, 25, () => ({ ok: true, say: this._intelLine(), tone: 'info' }));
        P('story', '📖', '听他讲一路', '免费 · 街头见闻', free, 18, () => ({ ok: true, say: `「${rnd(LINES.stories)}」`, tone: 'info' }));
        break;
      }
      case 'busker': {
        P('song', '🎸', '点一首歌 · $20', '随机曲目 · 交情 +2 · 咖啡因 12 秒', 20, 20, () => {
          if (!this._pay(20)) return { ok: false, say: '有钱捧个钱场，没钱捧个人场，站着听也行。' };
          const song = rnd(LINES.buskerSongs); this._buff('coffee', 12); this._rep(n, 2);
          return { ok: true, say: `«${song}» 的旋律响起，周围人都放慢了脚步。${rnd(LINES.buskerAfter)}（咖啡因 12 秒 · 交情 +2）`, tone: 'kill' };
        });
        P('tip', '👏', '打赏 $10', '交情 +1', 10, 5, () => {
          if (!this._pay(10)) return { ok: false, say: '不打赏也没关系，听歌免费。' };
          this._rep(n, 1);
          return { ok: true, say: `「${rnd(LINES.buskerAfter)}」（-$${10} · 交情 +1）`, tone: 'kill' };
        });
        break;
      }
      case 'shoeshine': {
        P('shine', '👞', '擦鞋 · $15', '咖啡因 15 秒（移速 +12%）· 交情 +1', 15, 30, () => {
          if (!this._pay(15)) return { ok: false, say: '擦鞋五块……哦不，现在十五了，钱不够？' };
          this._buff('coffee', 15); this._rep(n, 1);
          return { ok: true, say: `「${rnd(LINES.shine)}」鞋亮了，走路都带风（咖啡因 15 秒 · 交情 +1）。`, tone: 'kill' };
        });
        P('chat', '💬', '聊两句', '免费 · 街头见闻', free, 18, () => ({ ok: true, say: `「来擦鞋的什么人都有，穿西装的、穿制服的，还有刚从局子里出来的。」`, tone: 'info' }));
        break;
      }
      case 'news': {
        P('buy', '📰', '买份报纸 · $5', '获得报纸 · 看今日头条', 5, 12, () => {
          if (!this._pay(5)) return { ok: false, say: '两块……行吧五块，没钱就先赊着。' };
          const okGift = this._give(n, 'newspaper', 1);
          return { ok: true, say: `「${this._headlines(1)}」${okGift ? '（获得「报纸」×1）' : '（背包满了，只好站着看）'}`, tone: 'kill' };
        });
        P('headlines', '🗞', '看看今天头条', '免费 · 2~3 条动态新闻', free, 20, () => ({ ok: true, say: `🗞 今日头条：${this._headlines(3)}`, tone: 'info' }));
        break;
      }
      case 'fortune': {
        P('divine', '🔮', '算一卦 · $20', '动态卦象 + 随机小 buff · 交情 +2', 20, 45, () => {
          if (!this._pay(20)) return { ok: false, say: '卦不走空，二十块，图个吉利。' };
          this._rep(n, 2);
          const buff = rnd(['coffee', 'regen', 'adrenaline']);
          if (buff === 'coffee') this._buff('coffee', 15); else if (buff === 'regen') this._buff('regen', 6); else { this._buff('adrenaline', 8); if (this.player.cureDebuffs) this.player.cureDebuffs(['stun', 'concuss']); }
          const bname = buff === 'coffee' ? '咖啡因 15 秒' : buff === 'regen' ? '再生 6 秒' : '兴奋 8 秒';
          let extra = '';
          if (!s.flags.gift && Math.random() < 0.5) { if (this._give(n, 'lucky_charm', 1)) { s.flags.gift = true; extra = ' · 回赠「幸运护符」'; } }
          const num = hashStr(String(n.id) + '|' + Math.floor(this.t / 7)) % 100;
          return { ok: true, say: `「${this._fortune(n)}」幸运数字 ${num}。入卦后神清气爽（${bname} · 交情 +2${extra}）`, tone: 'kill' };
        });
        P('chat', '💬', '聊两句', '免费 · 卦摊闲谈', free, 20, () => ({ ok: true, say: `「信则有，不信则无。不过你刚才犹豫了，说明你信了一半。」`, tone: 'info' }));
        break;
      }
      case 'painter': {
        P('draw', '🖼', '画一张人像 · $40', '获得「人像速写」· 交情 +2', 40, 30, () => {
          if (!this.items || !this.items.inv.canFit('sketch', 1)) return { ok: false, say: '你背包都塞满了，先腾个地方放画。' };
          if (!this._pay(40)) return { ok: false, say: '画一张四十，不二价。' };
          this._give(n, 'sketch', 1); this._rep(n, 2);
          return { ok: true, say: `「${rnd(LINES.painter)}」（获得「人像速写」×1 · 交情 +2）`, tone: 'kill' };
        });
        P('chat', '💬', '聊两句', '免费 · 画摊见闻', free, 20, () => ({ ok: true, say: `「我画过上千张脸，最难忘的是个不肯笑的老人。」`, tone: 'info' }));
        break;
      }
      case 'photo': {
        P('shoot', '📷', '拍一张快照 · $20', '获得「拍立得」· 交情 +1', 20, 20, () => {
          if (!this.items || !this.items.inv.canFit('polaroid', 1)) return { ok: false, say: '背包满了，照片没处放——先清个格子？' };
          if (!this._pay(20)) return { ok: false, say: '拍一张二十，立等可取。' };
          this._give(n, 'polaroid', 1); this._rep(n, 1);
          return { ok: true, say: `「${rnd(LINES.photo)}」（获得「拍立得」×1 · 交情 +1）`, tone: 'kill' };
        });
        P('chat', '💬', '聊两句', '免费 · 摄影心得', free, 20, () => ({ ok: true, say: `「好照片不靠相机，靠等。等光、等云、等一个人走过来。」`, tone: 'info' }));
        break;
      }
      case 'warden': {
        P('way', '🧭', '问路', '免费 · 最近地标方位距离', free, 15, () => ({ ok: true, say: this._wayLine(), tone: 'info' }));
        P('water', '☕', '讨口热水喝', '免费 · 回血 8 + 咖啡因 12 秒', free, 90, () => {
          const h = this._heal(8); this._buff('coffee', 12); this._rep(n, 1);
          return { ok: true, say: `「${rnd(LINES.wardenWater)}」（+${h || 0} 生命 · 咖啡因 12 秒 · 交情 +1）`, tone: 'kill' };
        });
        P('traffic', '🚦', '问路况', '免费 · 地铁到站 + 提醒', free, 25, () => ({ ok: true, say: `${this._subwayLine()} 骑车开车都慢点，这路口我盯着呢。`, tone: 'info' }));
        break;
      }
      case 'courier': {
        P('road', '🛵', '打听路况', '免费 · 地铁到站 + 最近地标', free, 20, () => ({ ok: true, say: `${this._subwayLine()} ${this._wayLine()}`, tone: 'info' }));
        P('drink', '🥤', '买瓶水 · $6', '回血 12 + 咖啡因 8 秒', 6, 30, () => {
          if (!this._pay(6)) return { ok: false, say: '六块都没有？那这瓶算我请……开玩笑的，去旁边挣点吧。' };
          const h = this._heal(12); this._buff('coffee', 8);
          return { ok: true, say: `「单子还没来，请你喝口水。」冰水下肚 +${h || 0} 生命 · 咖啡因 8 秒。`, tone: 'kill' };
        });
        P('chat', '💬', '聊两句', '免费 · 骑手日常', free, 18, () => ({ ok: true, say: `「${rnd(['这单送到电视塔顶，电梯还坏了，腿都跑细了。', '超时一单扣三块，差评扣十块，这行不好干。', '刚才经过环街，那边好像在查车。'])}」`, tone: 'info' }));
        break;
      }
      case 'dogwalker': {
        P('pet', '🐕', '撸两下狗', '免费 · 咖啡因 15 秒 · 交情 +1', free, 60, () => {
          this._buff('coffee', 15); this._rep(n, 1);
          return { ok: true, say: `🐕 ${rnd(LINES.dog)}（咖啡因 15 秒：移速 +12% · 交情 +1）`, tone: 'kill' };
        });
        P('way', '🧭', '问路', '免费 · 最近地标方位距离', free, 20, () => ({ ok: true, say: this._wayLine(), tone: 'info' }));
        break;
      }
      case 'police': {
        const w = (this.police && this.police.wanted) || 0;
        if (w > 0) {
          P('surrender', '🚔', `自首缴罚 · $${this._fine()}`, '解除 ★' + w + ' 通缉 · 交情 +1', this._fine(), 0, () => {
            const cost = this._fine();
            if (!this._pay(cost)) return { ok: false, say: `罚款 $${cost} 都拿不出来？那就继续躲着吧，别在我面前晃。` };
            this.police.resetWanted(); this._rep(n, 1);
            return { ok: true, say: `「回头是岸。」你缴清了 $${cost} 罚款，★${w} 通缉撤销。`, tone: 'kill' };
          });
        }
        P('wanted', '📋', '查询通缉', '免费 · 查看当前通缉状态', free, 10, () => {
          const ww = (this.police && this.police.wanted) || 0;
          return { ok: true, say: ww > 0 ? `系统显示你背着 ★${ww} 通缉，罚款 $${this._fine()}；想销案就来自首缴罚。` : '查过了，系统里你是清白的，没案底。', tone: 'info' };
        });
        P('backup', '🚨', '请求巡警支援', '免费 · 呼叫城内警力（CT 可用）', free, 120, () => {
          const cb = this.copbuddy;
          if (!cb || !cb.ctBackup) return { ok: false, say: '支援系统还没上线，去警察局派遣亭看看吧。' };
          const r = cb.ctBackup();
          if (r && r.ok) return { ok: true, say: '「附近巡逻车马上到！」城内警力支援已呼叫，注意配合。', tone: 'kill' };
          return { ok: false, say: (r && r.why) ? `「${r.why}」` : '现在没法呼叫支援。' };
        });
        P('intel', '🕵', '治安情报', '免费 · T 产业 / 空投 / 通缉', free, 30, () => ({ ok: true, say: this._intelLine(), tone: 'info' }));
        break;
      }
      case 'soldier': {
        P('ration', '🍱', '领一份军用口粮 · $15', '回血 20 + 咖啡因 10 秒 · 交情 +1', 15, 40, () => {
          if (!this._pay(15)) return { ok: false, say: '军粮也按成本价，十五块，没钱可不行。' };
          const h = this._heal(20); this._buff('coffee', 10); this._rep(n, 1);
          return { ok: true, say: `「吃饱了才有力气。」军用口粮 +${h || 0} 生命 · 咖啡因 10 秒 · 交情 +1。`, tone: 'kill' };
        });
        P('intel', '🕵', '打听军情', '免费 · T 产业 / 空投 / 通缉', free, 30, () => ({ ok: true, say: this._intelLine(), tone: 'info' }));
        P('salute', '🫡', '敬个礼', '免费 · 咖啡因 10 秒 · 交情 +1', free, 60, () => {
          this._buff('coffee', 10); this._rep(n, 1);
          return { ok: true, say: '「同志辛苦了！」他回了个标准的军礼，你腰杆都挺直了几分（咖啡因 10 秒 · 交情 +1）。', tone: 'kill' };
        });
        break;
      }
      case 'guard': {
        P('watch', '📹', '调看监控', '免费 · 扫描 80 米内武装人员', free, 30, () => ({ ok: true, say: this._scanLine(), tone: 'info' }));
        P('way', '🧭', '问路', '免费 · 最近地标方位距离', free, 20, () => ({ ok: true, say: this._wayLine(), tone: 'info' }));
        P('chat', '💬', '聊两句', '免费 · 值守见闻', free, 18, () => ({ ok: true, say: `「${rnd(LINES.guard)}」`, tone: 'info' }));
        break;
      }
      case 'medic': {
        P('treat', '⚕', '紧急处理 · $30', '回血 35 + 清除流血/灼烧/中毒/眩晕 · 交情 +1', 30, 25, () => {
          const p = this.player;
          const bad = ['bleed', 'burn', 'poison', 'frost', 'stun', 'concuss', 'nausea'].filter((id) => p.hasStatus && p.hasStatus(id));
          if (p.hp >= 100 && !bad.length) return { ok: false, say: '你身体指标正常，不用浪费这三十块。' };
          if (!this._pay(30)) return { ok: false, say: '处理费三十，没钱……先给你止个血吧（算了，还是先凑钱）。' };
          const h = this._heal(35);
          let cured = 0; if (p.cureDebuffs) cured = p.cureDebuffs(['bleed', 'burn', 'poison', 'frost', 'stun', 'concuss', 'nausea']);
          this._rep(n, 1);
          return { ok: true, say: `「忍着点，马上好。」+${h || 0} 生命${cured ? ` · 清除 ${cured} 项负面状态` : ''} · 交情 +1。`, tone: 'kill' };
        });
        P('checkup', '📋', '免费体检', '免费 · 生命/护甲/负面状态报告', free, 20, () => {
          const p = this.player; const bad = Object.keys(p.st || {}).filter((id) => { const d = p.st[id]; return d && d.t > 0 && !['coffee', 'regen', 'adrenaline', 'painkiller', 'fury', 'aegis', 'cloak', 'ward', 'high_coke', 'high_meth', 'high_heroin'].includes(id); });
          const adv = p.hp < 40 ? '生命偏低，先去处理一下别再挨枪子。' : bad.length ? `有 ${bad.length} 项异常，建议尽快用药或来找我处理。` : '各项指标正常，注意休息。';
          return { ok: true, say: `🩺 体检报告：生命 ${Math.round(p.hp)}/100 · 护甲 ${Math.round(p.armor || 0)}/100${bad.length ? ' · 异常：' + bad.join('、') : ''}。${adv}`, tone: 'info' };
        });
        break;
      }
      case 'pharmacist': {
        P('consult', '💊', '咨询用药', '免费 · 根据状态推荐药品', free, 20, () => {
          const p = this.player, have = [];
          if (p.hasStatus && p.hasStatus('poison')) have.push('中毒：用「解毒剂」');
          if (p.hasStatus && (p.hasStatus('withdraw') || p.hasStatus('nausea'))) have.push('戒断/恶心：用「纳洛酮注射液」');
          if (p.hasStatus && p.hasStatus('bleed')) have.push('流血：用「绷带」');
          if ((p.armor || 0) < 40) have.push('护甲偏低：用「防弹插板」');
          if (p.hp < 60) have.push('生命偏低：用「急救包」或「绷带」');
          return { ok: true, say: have.length ? `「${have.join('；')}。」` : '「你气色不错，不用吃药，多喝热水。」', tone: 'info' };
        });
        P('antidote', '🧪', '配一剂解毒剂 · $90', '获得「解毒剂」×1 · 交情 +1', 90, 30, () => {
          if (!this.items || !this.items.inv.canFit('antidote', 1)) return { ok: false, say: '你背包满了，药没处放。' };
          if (!this._pay(90)) return { ok: false, say: '解毒剂九十，少了不卖。' };
          this._give(n, 'antidote', 1); this._rep(n, 1);
          return { ok: true, say: '「解毒剂配好了，收好。」（获得「解毒剂」×1 · 交情 +1）', tone: 'kill' };
        });
        P('painkiller', '✜', '买盒止痛药 · $100', '获得「止痛药」×1 · 交情 +1', 100, 30, () => {
          if (!this.items || !this.items.inv.canFit('painkiller', 1)) return { ok: false, say: '你背包满了，药没处放。' };
          if (!this._pay(100)) return { ok: false, say: '止痛药一百，概不赊账。' };
          this._give(n, 'painkiller', 1); this._rep(n, 1);
          return { ok: true, say: '「疼得厉害就吃一片，别过量。」（获得「止痛药」×1 · 交情 +1）', tone: 'kill' };
        });
        break;
      }
      case 'scholar': {
        P('analyze', '🛰', '情报分析', '免费 · 扫描武装人员 + 城市情报', free, 30, () => ({ ok: true, say: `${this._scanLine()} ${this._intelLine()}`, tone: 'info' }));
        P('lore', '📚', '听他讲讲', '免费 · 他这一行的门道', free, 20, () => ({ ok: true, say: this._loreLine(n), tone: 'info' }));
        break;
      }
      case 'mechanic': {
        P('repair', '🔧', '修车', '修好 14 米内最近的载具 · 按耐久收费', null, 8, () => {
          const v = this._nearestVeh(14);
          if (!v) return { ok: false, say: '把你的车开到 14 米内，我才好动手。' };
          const d = v.dmg; if (!d) return { ok: false, say: '这车我一时半会儿看不出毛病。' };
          if (d.dead) return { ok: false, say: '这车都烧成空架子了，拖回来也没用。' };
          if (d.hp >= d.hpMax) return { ok: false, say: '车况好得很，不用修，省点钱吧。' };
          const cost = this._repairCost(v);
          if (!this._pay(cost)) return { ok: false, say: `修好「${v.name}」要 $${cost}，钱不够。` };
          const before = Math.round(d.hp);
          d.hp = d.hpMax; d.state = 'ok'; d.burning = false; d.smokeT = 0; d.warned = false;
          this._rep(n, 1);
          return { ok: true, say: `🔧 扳手几下就把「${v.name}」修好了（耐久 ${before} → ${Math.round(d.hpMax)}，-$${cost} · 交情 +1）。`, tone: 'kill' };
        });
        P('check', '🔍', '检查车况', '免费 · 18 米内最近载具耐久/车窗', free, 15, () => {
          const v = this._nearestVeh(18);
          if (!v) return { ok: false, say: '附近没看到你的车，开近点。' };
          const d = v.dmg; if (!d) return { ok: false, say: '这车看不出毛病。' };
          const broken = (d.panes || []).filter((p) => p.broken).length;
          const stt = d.dead ? '已报废' : d.state === 'crit' ? '起火告急' : d.state === 'hurt' ? '受损' : '良好';
          return { ok: true, say: `🔍 车况：${v.name} · 耐久 ${Math.round(d.hp)}/${Math.round(d.hpMax)}（${stt}）· 碎窗 ${broken}/${(d.panes || []).length}。`, tone: 'info' };
        });
        P('chat', '💬', '聊行情', '免费 · 修车行见闻', free, 18, () => ({ ok: true, say: `「${rnd(['最近送来修的警车特别多，都是追人追到撞墙的。', '跑车看着漂亮，修起来要命。', '真出事的时候，车比人耐撞，信我。'])}」`, tone: 'info' }));
        break;
      }
      case 'chef': {
        P('soup', '🍲', '尝碗今日例汤', '免费 · 回血 15 + 咖啡因 10 秒', free, 45, () => {
          const h = this._heal(15); this._buff('coffee', 10); this._rep(n, 1);
          return { ok: true, say: `「${rnd(LINES.chefSoup)}」（+${h || 0} 生命 · 咖啡因 10 秒 · 交情 +1）`, tone: 'kill' };
        });
        P('meal', '🍱', '来份员工餐 · $15', '回血 35 + 再生 5 秒', 15, 30, () => {
          if (!this._pay(15)) return { ok: false, say: '员工餐十五，先付钱再开火。' };
          const h = this._heal(35); this._buff('regen', 5);
          return { ok: true, say: `「吃饱了才有力气干活。」+${h || 0} 生命 · 再生 5 秒。`, tone: 'kill' };
        });
        P('chat', '💬', '聊两句', '免费 · 后厨闲话', free, 18, () => ({ ok: true, say: `「${rnd(['后厨油烟大，但比外面的风雨强。', '今天的菜是早市刚拉来的，新鲜。', '会吃的人，都先喝汤。'])}」`, tone: 'info' }));
        break;
      }
      case 'clerk': {
        if (/柜员|银行|大堂经理|理财/.test(role)) {
          P('consult', '🏦', '咨询业务', '免费 · 账户 / 通缉罚款提示', free, 30, () => {
            const w = (this.police && this.police.wanted) || 0;
            return { ok: true, say: `「你身上现金 $${Math.round(this.player.money)}。${w > 0 ? `对了，你还有 ★${w} 通缉在身，罚款 $${this._fine()}。` : '没有通缉记录，信用良好。'} 建议贵重物品换成现金或存好，别在街上露白。」`, tone: 'info' };
          });
          P('vip', '☕', '在等候区歇会儿', '免费 · 回血 10 + 咖啡因 10 秒', free, 90, () => {
            const h = this._heal(10); this._buff('coffee', 10);
            return { ok: true, say: '大堂经理给你倒了杯咖啡：贵宾等候区请随意（+10 生命 · 咖啡因 10 秒）。'.replace('+10', `+${h || 0}`), tone: 'kill' };
          });
        } else if (/志愿者|驿站/.test(role)) {
          P('parcel', '📦', '看看驿站的包裹', '免费 · 每次回赠一件小物（1/位）', free, 90, () => {
            if (s.flags.parcel) return { ok: false, say: '今天的无主包裹已经发完啦，明天再来。' };
            const pickId = rnd(['sandwich', 'bandage', 'coffee', 'mineral_water']); 
            if (!this._give(n, pickId, 1)) return { ok: false, say: '你背包满了，先腾个格子再来领。' };
            s.flags.parcel = true; this._rep(n, 1);
            return { ok: true, say: `「有个超时未取的包裹，放着也是放着，给你吧。」（获得「${ITEMS[pickId].name}」×1）`, tone: 'kill' };
          });
          P('way', '🧭', '问路', '免费 · 最近地标方位距离', free, 20, () => ({ ok: true, say: this._wayLine(), tone: 'info' }));
        } else {
          P('pitch', '🛍', '问问店里卖什么', '免费 · 熟客交情 +1', free, 25, () => {
            this._rep(n, 1);
            const td = this.trade && this.trade.ensure ? this.trade.ensure(n) : null;
            const title = td && td.tpl ? td.tpl.title : '店里的货';
            return { ok: true, say: `「我们这儿是${title}，看看有没有合用的——常来的话给你算便宜点。」（交情 +1 → ${this._repLabel(n)}）`, tone: 'info' };
          });
          P('way', '🧭', '问路', '免费 · 最近地标方位距离', free, 20, () => ({ ok: true, say: this._wayLine(), tone: 'info' }));
        }
        break;
      }
      case 'postal': {
        P('postcard', '✉', '寄一张明信片 · $5', '咖啡因 12 秒 · 交情 +1', 5, 20, () => {
          if (!this._pay(5)) return { ok: false, say: '邮票五块，没钱可寄不了。' };
          this._buff('coffee', 12); this._rep(n, 1);
          return { ok: true, say: '「写给未来的自己？」你把明信片投进邮筒，心里轻快了不少（咖啡因 12 秒 · 交情 +1）。', tone: 'kill' };
        });
        P('parcel', '📦', '问问有没有我的包裹', '免费 · 可能有无人认领的小件（1/位）', free, 90, () => {
          if (s.flags.parcel) return { ok: false, say: '今天没有你的件了，改天再来问问。' };
          const pickId = rnd(['postcard', 'old_book', 'newspaper', 'mineral_water']);
          if (!this._give(n, pickId, 1)) return { ok: false, say: '你背包满了，包裹先寄存在我这儿。' };
          s.flags.parcel = true; this._rep(n, 1);
          return { ok: true, say: `「还真有一件无人认领的，地址模糊了，你拿去吧。」（获得「${ITEMS[pickId].name}」×1）`, tone: 'kill' };
        });
        break;
      }
      case 'fitness': {
        P('train', '🏋', '跟着练一组', '免费 · 兴奋 8 秒（移速 +25%）+ 回血 10', free, 45, () => {
          const h = this._heal(10); this._buff('adrenaline', 8); if (this.player.cureDebuffs) this.player.cureDebuffs(['stun', 'concuss']);
          return { ok: true, say: `一组高强度间歇下来，浑身是劲（+${h || 0} 生命 · 兴奋 8 秒：移速 +25%）。`, tone: 'kill' };
        });
        P('stretch', '🧘', '拉伸放松', '免费 · 回血 15', free, 30, () => {
          const h = this._heal(15);
          return { ok: true, say: `「肩放松，深呼吸……」+${h || 0} 生命。`, tone: 'kill' };
        });
        P('chat', '💬', '聊两句', '免费 · 训练心得', free, 18, () => ({ ok: true, say: `「${rnd(['体能够不够，跑两条街就知道。', '别硬撑，伤了腿连枪都端不稳。', '每天十分钟拉伸，比什么补药都管用。'])}」`, tone: 'info' }));
        break;
      }
      case 'student': {
        P('snack', '🍬', '分你点零食', '免费 · 回血 10', free, 40, () => {
          const h = this._heal(10);
          return { ok: true, say: `「给你一颗，就一颗哦！」（+${h || 0} 生命）`, tone: 'kill' };
        });
        P('gossip', '💬', '听校园八卦', '免费 · 青春版城市动态', free, 18, () => ({ ok: true, say: `「${rnd(LINES.student)}」${this._cityTalk()}`, tone: 'info' }));
        break;
      }
      case 'driver': {
        P('road', '🚦', '问路况', '免费 · 地铁到站 + 最近地标', free, 20, () => ({ ok: true, say: `${this._subwayLine()} ${this._wayLine()}`, tone: 'info' }));
        P('chat', '💬', '聊两句', '免费 · 老司机见识', free, 18, () => ({ ok: true, say: `「${rnd(LINES.driver)}」`, tone: 'info' }));
        break;
      }
      case 'worker': {
        P('way', '🧭', '问路', '免费 · 最近地标方位距离', free, 20, () => ({ ok: true, say: this._wayLine(), tone: 'info' }));
        P('chat', '💬', '聊行情', '免费 · 工地见闻', free, 18, () => ({ ok: true, say: `「${rnd(LINES.worker)}」`, tone: 'info' }));
        P('rest', '💧', '讨口水喝', '免费 · 回血 8 + 咖啡因 10 秒', free, 90, () => {
          const h = this._heal(8); this._buff('coffee', 10);
          return { ok: true, say: `「来，大壶茶管够！」（+${h || 0} 生命 · 咖啡因 10 秒）`, tone: 'kill' };
        });
        break;
      }
      case 'lottery': {
        P('ticket', '🎟', '买一注彩票 · $10', '试试手气：最高 $2000', 10, 8, () => {
          if (!this._pay(10)) return { ok: false, say: '十块钱一注，没钱只能看别人中奖。' };
          const r = Math.random(); let win = 0;
          if (r < 0.02) win = 2000; else if (r < 0.06) win = 500; else if (r < 0.16) win = 100;
          if (win > 0) { this.player.earnMoney(win); this._rep(n, 1); return { ok: true, say: `🎉 刮开一看——中了 $${win}！！「我就说你今天手气旺！」`, tone: 'kill' }; }
          return { ok: true, say: '「差一个号……下注一定中！」（彩票没中，-$${10}）'.replace('${10}', '10'), tone: 'info' };
        });
        P('chat', '💬', '聊两句', '免费 · 彩民百态', free, 18, () => ({ ok: true, say: `「${rnd(['昨天有个老头中了五千，当场请全店喝汽水。', '买彩票图个乐，别把饭钱搭进去。', '我这店开了十年，见过太多一夜暴富的梦。'])}」`, tone: 'info' }));
        break;
      }
      case 'netbar': {
        P('rest', '🖥', '上机歇会儿 · $10', '回血 25 + 咖啡因 15 秒', 10, 60, () => {
          if (!this._pay(10)) return { ok: false, say: '十块钱一小时，没钱包夜可不行。' };
          const h = this._heal(25); this._buff('coffee', 15);
          return { ok: true, say: `空调房里靠着椅背眯了一会儿，精神多了（+${h || 0} 生命 · 咖啡因 15 秒）。`, tone: 'kill' };
        });
        P('chat', '💬', '聊两句', '免费 · 网吧见闻', free, 18, () => ({ ok: true, say: `「${rnd(['通宵的老哥又来了，泡面加火腿肠，标配。', '刚有几个学生来开黑，被我撵回去写作业了。', '外面看着乱，其实我这店里最安全。'])}」`, tone: 'info' }));
        break;
      }
      default: {   // citizen
        if (n.job === 'warden') break;
        P('greet', '👋', '打个招呼', '免费 · 拉近交情', free, 20, () => {
          const A2 = NPC_ARCH.citizen;
          this._rep(n, 1);
          return { ok: true, say: `「${rnd(A2.greet)}」（交情 +1）`, tone: 'info' };
        });
        P('way', '🧭', '问路', '免费 · 最近地标方位距离', free, 15, () => ({ ok: true, say: this._wayLine(), tone: 'info' }));
        P('talk', '🏙', '聊聊这座城市', '免费 · 城市动态', free, 20, () => ({ ok: true, say: `「${this._cityTalk()}」`, tone: 'info' }));
        break;
      }
    }
    return A.map((a) => ({ ...a, label: a.label, cost: a.cost }));
  }

  _headlines(k = 3) {
    const out = [];
    const w = (this.police && this.police.wanted) || 0;
    if (w >= 3) out.push(`【突发】全城通缉 ★${w} 要犯，警方呼吁市民提供线索`);
    else if (w > 0) out.push(`【治安】警方正追查一名 ★${w} 嫌犯，路过车辆请配合检查`);
    const T = this.terror;
    if (T && T.enabled) {
      const drop = (T.drops || []).find((d) => !d.opened);
      if (drop) out.push('【快讯】城外发现不明空投补给，目击者称伴随武装人员');
      const down = (T.industries || []).find((i) => i.down);
      out.push(down ? `【产业】「${down.name}」突发瘫痪，疑遭袭击` : `【产业】「${(T.industries || [])[0] ? T.industries[0].name : 'T 产业'}」等 8 处据点照常运转，警方提醒市民远离`);
    }
    const trs = this.map && this.map.subway && this.map.subway.trains;
    if (trs && trs.length) { const tr = trs[0]; out.push(tr.moving ? '【交通】地铁 1 号线列车运行正常，中央站客流量平稳' : '【交通】地铁 1 号线列车正停靠站台，请乘客先下后上'); }
    out.push(rnd(['【民生】环街夜市人气回升，摊主称“一天能卖三百份”', '【天气】今夜海风较大，海上作业注意安全', '【体育】市运动会下周开幕，主场馆周边将临时管制', '【趣闻】游客称在电视塔下拍到“会发光的云”']));
    return out.slice(0, k).join(' / ');
  }

  /* ══════════════ 动作执行 / 渲染 ══════════════ */
  _act(i) {
    const n = this.npc; if (!n || !this.isOpen) return;
    const a = this.actions[i]; if (!a) return;
    const s = this.st(n);
    const left = (s.cd[a.id] || 0) - this.t;
    if (left > 0) { this.sfx.play('deny', { vol: 0.5 }); this._say(n, `还早呢，${Math.ceil(left)} 秒后再来吧（${a.label.replace(/ · \$.*$/, '')}）。`, 'warn'); return; }
    let res;
    try { res = a.run(n) || {}; } catch (e) { console.warn('[npcinteract]', e); res = { ok: false, say: '他挠了挠头，没太听懂你的意思。' }; }
    if (res.ok === false) {
      this.sfx.play('deny', { vol: 0.55 });
      this._say(n, res.say || res.why || '……', 'warn');
      return;
    }
    if (a.cd) { const cd = typeof a.cd === 'function' ? a.cd(n) : a.cd; if (cd > 0) s.cd[a.id] = this.t + cd; }
    this._say(n, res.say || '', res.tone || 'kill');
    this.sfx.play(res.sfx || (res.tone === 'info' ? 'click' : 'buy'), { vol: 0.55 });
    n.interactCount = (n.interactCount || 0) + 1;
    this.render();
  }

  _say(n, text, tone = 'info') {
    const role = n.role || '路人';
    const line = text && text.startsWith('「') ? text : text;
    const msg = line ? (line.startsWith(role) ? line : `「${role}」${line}`) : '';
    if (!msg) return;
    if (this.hud && this.hud.notify) this.hud.notify(msg, tone === 'warn' ? 'warn' : (tone === 'info' ? 'info' : 'kill'));
    if (this.isOpen) {
      this.log.unshift({ role, text: msg, tone, t: this.t });
      if (this.log.length > 5) this.log.length = 5;
      if (this.el && this.el.log) this._renderLog();
    }
  }
  _renderLog() {
    const L = this.el.log; if (!L) return;
    if (!this.log.length) { L.innerHTML = '<span class="ni-log-empty">选择上面的专属互动，看看这位职业 NPC 怎么回应你。</span>'; return; }
    L.innerHTML = this.log.map((x) => `<div class="ni-log-row ${x.tone === 'warn' ? 'warn' : x.tone === 'kill' ? 'ok' : ''}">${esc(x.text)}</div>`).join('');
  }

  render() {
    const n = this.npc; if (!n || !this.isOpen) return;
    const arch = this.archOf(n); this.arch = arch;
    const A = NPC_ARCH[arch] || NPC_ARCH.citizen;
    const E = this.el;
    E.emoji.textContent = A.emoji;
    E.name.textContent = (n.r && n.r.info && n.r.info.name) || n.role || '路人';
    E.role.textContent = `${n.role || '市民'}${n.job ? ' · 街头职业' : (n.shop ? ' · 店员/住客' : '')}`;
    E.tag.textContent = `${A.emoji} ${A.name} · ${A.tag}`;
    E.rel.textContent = `🤝 交情：${this._repLabel(n)}`;
    E.money.textContent = `💵 你的现金 $${Math.round(this.player.money)}`;
    E.quote.textContent = `「${this._pick(n, A.greet, 3)}」 ${A.name}的专属互动——每个职业打交道的方式都不一样。`;
    this.actions = this.actionsFor(n);
    const s = this.st(n);
    E.actions.innerHTML = this.actions.map((a, i) => {
      const left = (s.cd[a.id] || 0) - this.t;
      const costTxt = a.cost == null ? '免费' : (a.cost > 0 ? `$${a.cost}` : '免费');
      const poor = a.cost != null && a.cost > 0 && this.player.money < a.cost;
      return `<button type="button" class="ni-btn${left > 0 ? ' cool' : ''}${poor ? ' poor' : ''}" data-i="${i}" title="${esc(a.sub || '')}">
        <span class="ni-ico">${a.ico}</span>
        <span class="ni-main"><b>${esc(a.label)}</b><em>${esc(a.sub || '')}</em></span>
        <span class="ni-cost">${left > 0 ? '⏳ ' + Math.ceil(left) + 's' : esc(costTxt)}</span>
      </button>`;
    }).join('');
    E.hint.textContent = `${A.name} · ${this.actions.length} 项职业专属互动`;
    // 底部：交易 / 上车
    E.trade.textContent = '🛒 交易 / 货摊';
    if (n.ride) { E.invite.textContent = '🚪 请他下车'; E.invite.classList.add('on'); E.invite.classList.remove('no'); }
    else if (n.noRide) { E.invite.textContent = '🚶 看摊走不开'; E.invite.classList.add('no'); E.invite.classList.remove('on'); }
    else {
      const v = this.player.inVehicle || n._nearVeh || null;
      E.invite.textContent = v ? `🚗 请他上「${v.name}」` : '🚗 招呼上车（站到车旁）';
      E.invite.classList.toggle('on', !!v); E.invite.classList.toggle('no', !v);
    }
    this._renderLog();
  }

  _tickPanel() {
    const n = this.npc; if (!n || !this.isOpen || !this.el) return;
    this.el.money.textContent = `💵 你的现金 $${Math.round(this.player.money)}`;
    this.el.rel.textContent = `🤝 交情：${this._repLabel(n)}`;
    if (!this.actions || !this.el.actions) return;
    const s = this.st(n);
    let needRe = false;
    this.el.actions.querySelectorAll('.ni-btn').forEach((b) => {
      const a = this.actions[+b.dataset.i]; if (!a) return;
      const left = (s.cd[a.id] || 0) - this.t;
      const cost = b.querySelector('.ni-cost');
      if (left > 0) { b.classList.add('cool'); if (cost) cost.textContent = '⏳ ' + Math.ceil(left) + 's'; }
      else {
        if (b.classList.contains('cool')) { b.classList.remove('cool'); needRe = true; }
        if (a.cost != null && a.cost > 0) b.classList.toggle('poor', this.player.money < a.cost);
      }
    });
    if (needRe) this.render();   // 冷却刚结束 → 重建一次，恢复价格显示
  }

  /* ══════════════ 环境职业行为（城市逻辑：路口提示 / 警察警告 / 摊贩吆喝） ══════════════ */
  update(dt, t) {
    this.t = t;
    if (this.isOpen) {
      this._liveAcc += dt;
      if (this._liveAcc >= 0.25) { this._liveAcc = 0; this._tickPanel(); }
      return;
    }
    this._ambT -= dt;
    if (this._ambT > 0) return;
    this._ambT = 3.6;
    this._ambient(t);
  }

  _ambient(t) {
    const p = this.player; if (!p || !p.alive || !p.pos) return;
    if (t - this._lastSpoke < 7) return;
    const npcs = this.npcs && this.npcs.npcs; if (!npcs || !npcs.length) return;
    const px = p.pos.x, pz = p.pos.z, py = p.pos.y || 0;
    // 玩家载具速度
    let speed = 0; const v = p.inVehicle;
    if (v && v.rb) { try { const lv = v.rb.linvel(); speed = Math.hypot(lv.x, lv.z); } catch (e) {} }
    const w = (this.police && this.police.wanted) || 0;
    for (const n of npcs) {
      const r = n.r; if (!r || !r.alive || n.ride || n.board) continue;
      const dx = r.x - px, dz = r.z - pz; if (Math.abs(dz) > 10 || Math.abs(dx) > 10) continue;
      const d = Math.hypot(dx, dz); if (Math.abs((r.y || 0) - py) > 2.6) continue;
      const arch = this.archOf(n); if (arch === 'citizen' || arch === 'police' || arch === 'guard') { if (d > 9) continue; } else if (d > 5.2) continue;
      const s = this.st(n);
      if (t < (s.ambT || 0)) continue;
      let msg = '', gap = 22;
      if ((arch === 'warden' || arch === 'police') && speed > 16 && !p.inVehicle?.heli) {
        msg = `🚦 ${n.role || '交通协管员'}：「${speed > 24 ? '开这么快赶着投胎啊！' : '路口慢点开！'}限速！注意行人！」`; gap = 16;
      } else if (arch === 'police' && w > 0) {
        msg = `🚔 ${n.role || '民警'}：「那边那个通缉犯！站住！」`; gap = 26;
      } else if (arch === 'police' && w === 0 && d < 5 && Math.random() < 0.5) {
        msg = `🚔 ${n.role || '民警'}：「有事打 110，没事早点回家。」`; gap = 40;
      } else if (!v && arch === 'foodstall') {
        const F = STALL_FOOD[n.job] || FOOD_FALLBACK;
        msg = `🍽 ${n.role || '摊主'}：「${F.line}」`; gap = 38;
      } else if (!v && arch === 'beggar') {
        msg = `🙏 ${n.role || '乞丐'}：「行行好……给口饭吃吧。」`; gap = 38;
      } else if (!v && arch === 'vendor' && Math.random() < 0.6) {
        msg = `${NPC_ARCH.vendor.emoji} ${n.role || '摊主'}：「${rnd(['看一看，瞧一瞧！', '随便看，不买不要紧！', '新到的货，就剩这几件了。'])}」`; gap = 40;
      } else if (!v && arch === 'busker' && Math.random() < 0.5) {
        msg = `🎸 ${n.role || '街头艺人'}的歌声顺着风飘了过来，脚步都轻快了。`; gap = 45;
      }
      if (msg) { s.ambT = t + gap; this._lastSpoke = t; this.hud.notify(msg, 'info'); if (this.sfx) this.sfx.play('click', { vol: 0.25 }); break; }
    }
  }
}
