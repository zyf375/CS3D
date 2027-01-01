// v4.52：活城 3.0 —— NPC 社交系统（npcchat.js）
// ── 设计目标：让城市像真的城市，NPC 之间会自己交谈 ─────────────────────────────
//   · 搭话（pass）：两个行人走碰头 → 停下、转身面对面、你来我往 3~6 句，聊完各自赶路
//   · 串门（visit）：行人看到摊主 / 乞丐 / 艺人 / 协管 / 擦鞋匠…… → 主动走过去站在摊位前聊
//   · 打电话（phone）：行人边走边接电话，抬手贴耳、对着空气说几句
//   · 招呼（greet）：与玩家擦肩而过时点头问好；摊主看到玩家走近会吆喝两句
//   · 头顶 3D 气泡：canvas 贴图 Sprite 池（12 个复用），姓名 + 台词、按身份配色、弹出/淡出动画、远了自动隐藏
//   · 话题库按职业对（学生/工人/上班族/游客/摊主/乞丐/艺人/协管/卖报/算命/画师/摄影/修鞋/骑手/医护/学者/保安/军人…）
//     并结合城市实时状态（时段 / 通缉 / 地铁 / T 产业瘫痪 / 天气：从 main.js getCtx 注入）
//   · 性能：只围绕玩家半径（GPU 46m / CPU 26m）挑选对象；GPU 最多 4 场并行、CPU 2 场；气泡只在台词切换时重画
// npc.js 负责姿态：n.talk = { conv, side, partner } → _talkPose；n.approach = { x, z, s, t } → _approachMove；n.solo → 叠加手势
import * as THREE from 'three';

const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Hiragino Sans GB", sans-serif';
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const chance = (p) => Math.random() < p;
const TAU = Math.PI * 2;

/* ═══════════════════════════ 话题库 ═══════════════════════════ */
// 每段对话 = [[谁(0=发起方/顾客/行人a, 1=对方/摊主/行人b), 台词], ...]
const PASS = {
  friends: [
    [[0, '老张！好巧啊，你也走这条路？'], [1, '可不是嘛，刚下班。你今天倒是挺早。'], [0, '今天活儿少，早点回去歇着。'], [1, '羡慕，我还得再跑一趟。']],
    [[0, '哎，等一下——上次借你的伞还你。'], [1, '哟，还记着呢？我都忘了。'], [0, '说好了要还的嘛。'], [1, '行，够意思，改天请你喝奶茶。']],
    [[0, '好几天没见你了，最近忙啥呢？'], [1, '忙得脚不沾地，哪有空出来转。'], [0, '再忙也得喘口气啊。'], [1, '说得对，今晚就去吃顿好的。']],
    [[0, '上回你说的那家店，我去吃了。'], [1, '怎么样，没骗你吧？'], [0, '是真香，排队排了二十分钟也值。'], [1, '哈哈，下次错峰去，不用等。']],
  ],
  neighbor: [
    [[0, '今天这风可真大，晾的衣服差点吹跑。'], [1, '可不是，我早上追了半条街。'], [0, '哈哈，改天换个结实点的夹子吧。']],
    [[0, '你家楼下那家早餐店还开着吗？'], [1, '开着呢，豆浆还是两块钱一杯。'], [0, '那明天早上一起去？'], [1, '行啊，七点半楼下见。']],
    [[0, '昨晚又停水了，你家存水了吗？'], [1, '存了两桶，够用两天。'], [0, '这栋楼的老管道，真该换了。'], [1, '物业说下个月来修，谁知道呢。']],
    [[0, '你家孩子最近学习怎么样？'], [1, '别提了，天天抱着手机。'], [0, '都一样，得管管。'], [1, '管多了还嫌烦，难啊。']],
  ],
  food: [
    [[0, '中午吃啥了？'], [1, '楼下那家煎饼果子，加蛋加肠，香！'], [0, '说得我都饿了，回头我也去整一套。'], [1, '去早点，晚了要排队。']],
    [[0, '听说街角新开了家烤串摊？'], [1, '昨晚去试了，炭火味儿正。'], [0, '多少钱一串？'], [1, '两块五，十串还送饮料。'], [0, '走，晚饭有着落了。']],
    [[0, '这附近有什么好吃的推荐吗？'], [1, '往前走两个路口，那家牛肉面一绝。'], [0, '记住了，回头就去。'], [1, '记得加个卤蛋。']],
  ],
  directions: [
    [[0, '师傅，问一下，地铁站怎么走？'], [1, '前面路口右转，看到大牌子下去就是站厅。'], [0, '好嘞，多谢多谢！'], [1, '不客气，慢走。']],
    [[0, '请问，最近的公交站台在哪边？'], [1, '过马路往左，走一百米左右。'], [0, '谢谢啊，我第一次来这片。'], [1, '欢迎欢迎，这城挺好逛的。']],
    [[0, '大哥，去中央广场是不是一直往前走？'], [1, '对，过了红绿灯再走一段就到了。'], [0, '大概多远？'], [1, '十分钟脚程，懒得走就坐地铁。']],
  ],
  office: [
    [[0, '今天的会你听了吗？'], [1, '听了，一小时，全是废话。'], [0, '哈哈，小点声，别让领导听见。'], [1, '放心，他也知道我说的啥意思。']],
    [[0, '这个月的报表你弄完了吗？'], [1, '还差最后一页，眼睛都花了。'], [0, '要我帮你对一下数吗？'], [1, '那太好了，中午请你喝咖啡。']],
    [[0, '你加班到几点？'], [1, '看这架势，又得十点。'], [0, '那早点叫车吧，晚了不好打。']],
  ],
  worker: [
    [[0, '今天又加班？'], [1, '加到九点，工钱还没算清。'], [0, '包工头又拖？'], [1, '哎，说月底一起结。'], [0, '到时候记得催，别吃亏。']],
    [[0, '你那边脚手架搭好没？'], [1, '搭好了，就等明早浇筑。'], [0, '风这么大，安全绳一定要系。'], [1, '放心，捆得结结实实。']],
    [[0, '这活儿干完能歇几天不？'], [1, '看下一单啥时候来。'], [0, '身体是本钱，别硬撑。']],
  ],
  student: [
    [[0, '你数学作业写完没？'], [1, '最后两道大题不会……'], [0, '我也不会，明天早读找课代表对一下？'], [1, '行，别抄错步骤就行。'], [0, '哈哈，抄错那叫原创。']],
    [[0, '下周月考你复习到哪了？'], [1, '才看到第三章，头都大了。'], [0, '听说这次物理特别难。'], [1, '难就难吧，考完去吃炸鸡。']],
    [[0, '校门口小卖部的辣条涨价了！'], [1, '涨了多少？'], [0, '五毛，现在三块一包。'], [1, '不吃了，吃不起。']],
    [[0, '放学别急着走，球场来一局？'], [1, '作业还一堆呢……'], [0, '打半小时就回，走吧！'], [1, '那你请我喝汽水。']],
  ],
  tourist: [
    [[0, '这城市好大啊，一天根本逛不完。'], [1, '是啊，光那个电视塔就能玩半天。'], [0, '听说晚上还有灯光秀？'], [1, '八点开始，别错过。']],
    [[0, '你也是来旅游的？'], [1, '对啊，第一次来，路都不认得。'], [0, '我也是，跟着人群走准没错。'], [1, '哈哈，那咱俩可别一起迷路。']],
  ],
  sport: [
    [[0, '昨晚那场球看了吗？'], [1, '看了，最后那个三分绝了！'], [0, '我喊得嗓子都哑了。'], [1, '下一场约个时间一起看？']],
    [[0, '今天跑了几公里？'], [1, '五公里，配速还破了纪录。'], [0, '厉害啊，带带我呗。'], [1, '明早六点江边，别迟到。']],
  ],
  tech: [
    [[0, '新出的那款游戏你买了吗？'], [1, '买了，画面是真的顶。'], [0, '你这显卡带得动？'], [1, '调低了画质，凑合玩。']],
    [[0, '我手机昨天又卡又烫，咋回事？'], [1, '后台开太多了吧，清一清。'], [0, '清了也一样。'], [1, '那该换电池了。']],
  ],
  weekend: [
    [[0, '周末打算干嘛？'], [1, '本来想去海边，预报说要下雨。'], [0, '那去图书馆呗，有暖气。'], [1, '这个可以有，顺便把资料查了。']],
    [[0, '放假准备回家吗？'], [1, '回，票都抢好了。'], [0, '羡慕，我还没抢到。'], [1, '定个闹钟，半夜放票。']],
  ],
  hobby: [
    [[0, '你听说了吗，中央广场今晚有街头演出。'], [1, '真的？几点开始？'], [0, '七点半，听说还有个弹吉他特别好的。'], [1, '那必须去捧个场。']],
    [[0, '你看那栋楼，像不像积木搭的？'], [1, '哈哈，设计师估计小时候积木没少玩。'], [0, '晚上灯一亮还挺好看。']],
  ],
  argue: [
    [[0, '你这人怎么走路的？差点撞到你知不知道！'], [1, '路这么宽，我又没碰到你。'], [0, '哼，走路看着点！'], [1, '行了行了，各走各的。']],
    [[0, '便宜点嘛，便宜点我就买了。'], [1, '这已经是最低价了，再低要亏本。'], [0, '那算了，拐角那家更便宜。'], [1, '哎哎，回来回来，给你抹个零。']],
  ],
  // 城市实时状态注入（ctx → 动态拼成一段）
  cityWanted: [
    [[0, '你听说了吗？最近城里到处在通缉人。'], [1, '嘘——小声点，街上巡逻的多了不少。'], [0, '可不是，连路口都设了卡。'], [1, '没事早点回家，别凑热闹。']],
  ],
  cityDown: [
    [[0, '昨晚城东那片灯全灭了，听说是一家厂子出了大事。'], [1, '我也看见了，火光映红半边天。'], [0, '今早抢修队就进场了。'], [1, '但愿早点恢复，这城里可离不开它。']],
  ],
  cityTrain: [
    [[0, '地铁刚过去一趟，你赶上了吗？'], [1, '没赶上，站在楼梯口就看着门关了。'], [0, '等下一班呗，几分钟的事。'], [1, '也只能这样了。']],
  ],
  cityRain: [
    [[0, '又下雨了，伞带了没？'], [1, '没带，跑两步就到了。'], [0, '淋湿了别感冒。'], [1, '没事，年轻扛得住。']],
  ],
  citySunny: [
    [[0, '今天天气真好啊，天上一朵云都没有。'], [1, '这么好的天，不出门都对不起它。'], [0, '走，去公园转转？'], [1, '正合我意。']],
  ],
  morning: [
    [[0, '早啊，今天起得挺早。'], [1, '没办法，要上班嘛。'], [0, '吃早饭了没？'], [1, '路上买了两个包子。']],
  ],
  lunch: [
    [[0, '中午吃点啥呢，天天纠结。'], [1, '我随便，别吃太油腻就行。'], [0, '那家快餐怎么样？'], [1, '行，走。']],
  ],
  evening: [
    [[0, '下班啦？今天还挺早。'], [1, '难得准点一次，回家吃口热饭。'], [0, '羡慕，我还得回去加班。'], [1, '悠着点，钱是赚不完的。']],
  ],
  night: [
    [[0, '这么晚了还在外面晃？'], [1, '刚加完班，出来透口气。'], [0, '夜里凉，早点回吧。'], [1, '嗯，这就回去。']],
  ],
};

// 串门（visit）：0 = 走过来的路人（顾客），1 = 摊主 / 乞丐 / 艺人……（被访者）
const VISIT = {
  jianbing: [
    [[0, '老板，来一套煎饼果子，加蛋加肠。'], [1, '好嘞！辣酱要吗？'], [0, '微辣就行。'], [1, '稍等——薄脆现炸的，好了，八块。'], [0, '谢啦，闻着就香！']],
    [[0, '还有煎饼吗？'], [1, '面糊还热乎着呢，要几张？'], [0, '来一张，多撒点葱。'], [1, '得嘞，马上好。']],
  ],
  bbq: [
    [[0, '老板，来十串羊肉串。'], [1, '要辣不？'], [0, '多放孜然少放辣。'], [1, '好嘞，炭火正旺，马上就好！']],
    [[0, '今天生意怎么样？'], [1, '忙得脚不沾地，刚卖完两大把。'], [0, '那给我来五串，剩啥烤啥。'], [1, '行，多送你一串。']],
  ],
  tea: [
    [[0, '一杯手打柠檬茶，少冰。'], [1, '好嘞，暴打两下，包你清醒！'], [0, '哈哈，就冲你这句话。'], [1, '六块，拿好！']],
    [[0, '今天排队的人还挺多啊。'], [1, '天热嘛，来杯冰的？'], [0, '来两杯，给同事带的。'], [1, '两杯一起，给你打八折。']],
  ],
  fruit: [
    [[0, '老板，西瓜甜不甜？'], [1, '不甜不要钱！今早刚到的。'], [0, '那来一半。'], [1, '好嘞，给您切好装盒。']],
    [[0, '水果怎么卖？'], [1, '十块一盒，随便挑。'], [0, '来两盒。'], [1, '好嘞，再送你两个李子尝尝。']],
  ],
  flower: [
    [[0, '花怎么卖？'], [1, '十五一束，刚进的玫瑰。'], [0, '包一束吧。'], [1, '好嘞，给你包得漂漂亮亮的。']],
    [[0, '这束百合真香。'], [1, '有眼光，今早才到的。'], [0, '给我来一束，送人的。'], [1, '送人最合适，保准喜欢。']],
  ],
  books: [
    [[0, '这书多少钱？'], [1, '十块，品相好着呢。'], [0, '这本我找了很久了！'], [1, '眼力真好，给你留着。']],
    [[0, '有讲这座城市历史的书吗？'], [1, '有有有，最下面那排。'], [0, '我看看……就这本吧。'], [1, '好嘞，拿好。']],
  ],
  souvenir: [
    [[0, '这个纪念品挺有意思。'], [1, '本地手艺人做的，就剩两个了。'], [0, '那我买一个。'], [1, '谢谢惠顾，慢走！']],
    [[0, '给朋友带点啥好呢？'], [1, '这个冰箱贴卖得最好，小巧又好带。'], [0, '来三个吧。'], [1, '好嘞，给您包起来。']],
  ],
  beggar: [
    [[1, '行行好……给口热饭吃吧。'], [0, '（翻了翻口袋，放下几枚硬币）拿去买个包子。'], [1, '谢谢好人，好人一生平安！'], [0, '天冷，多保重。']],
    [[1, '好心人，赏口饭吃吧……'], [0, '（叹了口气，放下一张纸币）'], [1, '菩萨保佑你，顺顺利利。']],
    [[1, '行行好……'], [0, '（摆了摆手，快步走开）'], [1, '哎……这世道。']],
  ],
  busker: [
    [[1, '想听点什么？随便点一首。'], [0, '来一首《霓虹下的旧梦》！'], [1, '好嘞，这首献给你——'], [0, '（鼓掌）弹得真好！']],
    [[1, '路过的朋友，听完这首歌再走嘛。'], [0, '（停下脚步听了一会儿，往琴盒里放了张钞票）'], [1, '谢谢老板！下一首送给你！']],
  ],
  shoeshine: [
    [[0, '师傅，鞋能擦吗？'], [1, '能，两分钟锃亮，坐这儿。'], [0, '轻点擦，这鞋刚买的。'], [1, '放心，手底下有数。']],
    [[0, '擦一双多少钱？'], [1, '五块，擦不亮不要钱。'], [0, '那来一双。'], [1, '好嘞，您坐稳。']],
  ],
  news: [
    [[0, '来一份报纸。'], [1, '两块，今天头条劲爆——'], [0, '又出啥事了？'], [1, '自己看，看完再聊。']],
    [[0, '大爷，今天的头条是啥？'], [1, '嘿，这城里的新鲜事天天有！'], [0, '那给我来一份。'], [1, '两块钱，拿好。']],
  ],
  fortune: [
    [[0, '先生，帮我看看运势？'], [1, '坐好，我掐指一算——'], [1, '你最近要走财运，但得防着身边的小人。'], [0, '真的假的？借您吉言。']],
    [[0, '算一卦多少钱？'], [1, '随缘，准了再给。'], [0, '那算算我啥时候发财。'], [1, '嗯……快了，就在这个月。']],
  ],
  painter: [
    [[0, '画一张要多久？'], [1, '十分钟，坐这儿别动。'], [0, '画得像我吗？'], [1, '比真人还精神，放心。']],
    [[0, '画得真好，多少钱一张？'], [1, '三十，画完带走。'], [0, '行，给我来一张。']],
  ],
  photo: [
    [[0, '师傅，帮我拍一张。'], [1, '站那儿，笑一个——三、二、一！'], [0, '拍得咋样？'], [1, '立等可取，绝了。']],
    [[0, '拍一张多少钱？'], [1, '十五，马上出片。'], [0, '那我摆个造型。'], [1, '对，就这个角度，别动！']],
  ],
  warden: [
    [[0, '师傅，这个路口怎么过？'], [1, '等绿灯，走斑马线，别抢。'], [0, '好嘞，谢谢师傅。'], [1, '慢点走，注意右转的车！']],
    [[0, '协管师傅，辛苦了！'], [1, '不辛苦，路口平安比啥都强。'], [1, '过马路记得看灯啊。']],
  ],
  courier: [
    [[0, '哥们儿，今天单子多不？'], [1, '跑了二十单了，腿都软了。'], [0, '辛苦了，喝口水。'], [1, '谢了，还有三单没送。']],
    [[0, '这行现在好干吗？'], [1, '多劳多得呗，就是风吹日晒。'], [0, '注意安全，别骑太快。']],
  ],
  chef: [
    [[0, '师傅，今天的例汤是什么？'], [1, '老火靓汤，刚熬好的。'], [0, '来一碗！'], [1, '好嘞，稍等。']],
    [[0, '好香啊，做的什么？'], [1, '招牌红烧肉，马上就出锅。'], [0, '给我留一份！']],
  ],
  guard: [
    [[0, '请问这栋楼能进吗？'], [1, '登记一下就行，电梯在左手边。'], [0, '明白了，谢谢。']],
    [[0, '师傅，这边安全吗？'], [1, '有我在，放心。'], [0, '那辛苦了。']],
  ],
  soldier: [
    [[0, '同志，能问一下路吗？'], [1, '直走第二个路口右拐。'], [0, '谢谢同志！'], [1, '不客气，注意安全。']],
  ],
  medic: [
    [[0, '护士，我有点头晕。'], [1, '先坐下，我给您量个血压。'], [0, '谢谢。'], [1, '最近别熬夜，多喝水。']],
  ],
  pharmacist: [
    [[0, '有没有治头疼的药？'], [1, '有，这个一天两次，饭后吃。'], [0, '好的，来一盒。'], [1, '记得别空腹吃。']],
  ],
  scholar: [
    [[0, '听说您对这座城市很了解？'], [1, '住了三十年，哪条路都熟。'], [0, '那给我讲讲呗。'], [1, '说来话长——先从这条街的名字讲起。']],
  ],
  mechanic: [
    [[0, '师傅，我车最近老有异响。'], [1, '停哪了？开过来我听听。'], [0, '就停拐角那儿。'], [1, '行，多半是刹车片该换了。']],
  ],
  clerk: [
    [[0, '你好，这里能刷卡吗？'], [1, '可以的，这边结账。'], [0, '好的，谢谢。']],
    [[0, '请问洗手间在哪边？'], [1, '走到底左转就是。'], [0, '谢谢！']],
  ],
  citizen: [
    [[0, '师傅，在这儿等人呢？'], [1, '是啊，约了朋友，还没到。'], [0, '那我不打扰了。'], [1, '慢走啊。']],
    [[0, '这附近晚上热闹吗？'], [1, '热闹，夜市一开全是人。'], [0, '那我晚上再来逛逛。']],
  ],
  dogwalker: [
    [[0, '你家狗狗真乖！'], [1, '它呀，出来就撒欢，回去就装乖。'], [0, '能摸摸吗？'], [1, '摸吧，它不咬人。']],
  ],
  _default: [
    [[0, '您好，打扰一下。'], [1, '没事，你说。'], [0, '就是随便问问，这附近热闹吗？'], [1, '挺热闹的，慢慢逛吧。']],
  ],
};

// 邻摊唠嗑（两个固定岗位的街头职业 NPC 隔摊聊天）
const BANTER = [
  [[0, '老李，今儿生意咋样啊？'], [1, '还行还行，刚卖出去三份。'], [0, '那不错，我这还半锅呢。'], [1, '别急，一会儿下班人就多了。']],
  [[0, '你这辣椒面哪儿进的货？闻着真香。'], [1, '独家配方，概不外传！'], [0, '说说嘛，我又不抢你生意。'], [1, '哈哈，改天分你一小包。']],
  [[0, '这天看着要下雨啊。'], [1, '下吧下吧，下雨人就都往商场里钻了。'], [0, '那咱这摊可咋整？'], [1, '收早点呗，反正钱是赚不完的。']],
  [[0, '你家孩子今年上几年级了？'], [1, '初二了，天天就知道玩手机。'], [0, '都一样，我家那个也是。'], [1, '哎，现在的孩子啊。']],
  [[0, '昨晚收摊挺晚啊？'], [1, '碰上几个逛夜市的年轻人，一直聊到十一点。'], [0, '年轻人嘛，夜生活才刚开始。'], [1, '咱是熬不动喽。']],
  [[0, '听说了吗，街口那家要转租了。'], [1, '真的假的？位置那么好。'], [0, '说是房租涨了，扛不住。'], [1, '唉，这年头做什么都不容易。']],
  [[0, '来，尝尝我今天新调的酱。'], [1, '嗯——可以啊！咸淡正好。'], [0, '那必须的，回头摆出来当招牌。'], [1, '祝你好生意！']],
  [[0, '城管刚才过去了没？'], [1, '刚走，推车往后挪了半米。'], [0, '那咱这摊位都合规的吧？'], [1, '放心，手续齐全着呢。']],
];

const PHONE = [
  ['喂？妈，我快到了……', '嗯，路上有点堵。', '知道了知道了，马上到家。', '好，挂了啊。'],
  ['喂，王总，方案我发您邮箱了。', '对，第三页那个数据是最新的。', '好的，我下午再改一版。', '行，那就这样。'],
  ['喂？外卖到楼下了，您下来取一下。', '放门卫那儿不行，怕丢。', '好的，我这就下去。'],
  ['喂，是我。', '今晚不回去吃了，你们先吃。', '嗯，别等我。', '挂了啊。'],
  ['喂？师傅，我车坏半路上了……', '就在环街路口这儿。', '多久能到？', '好，我等着。'],
  ['喂，老李，晚上聚餐来不来？', '对，老地方。', '行，七点见。', '好嘞，不见不散。'],
  ['喂，快递放前台就行。', '对，收件人写我名字。', '麻烦了啊，谢谢。'],
];

const GREET = {
  morning: ['早啊！', '早上好，吃了吗？', '早，今天精神不错！'],
  noon: ['吃了吗您呐？', '中午好！', '歇会儿再忙吧。'],
  afternoon: ['下午好。', '出来溜达啊？', '今天天气不错。'],
  evening: ['下班啦？', '晚上好，散步呢？', '辛苦了，早点歇着。'],
  night: ['夜深了，早点回家。', '这么晚还在外头？', '夜里凉，多穿点。'],
};

const HAWK = {
  jianbing: ['煎饼果子——加蛋加肠，现做现卖！', '热乎的煎饼，来一套不？'],
  bbq: ['烤串烤串——刚上炉的！', '要辣不？香得飘一路！'],
  tea: ['手打柠檬茶——暴打两下，透心凉！'],
  fruit: ['现切水果——十块一盒，包甜！'],
  flower: ['卖花咯——新鲜玫瑰，送人最合适！'],
  books: ['旧书旧杂志——两块钱淘一本！'],
  souvenir: ['纪念品看一看——本地手艺，就剩几件！'],
  beggar: ['行行好……给口饭吃吧……'],
  busker: ['路过的朋友，听完这首歌再走嘛——'],
  news: ['号外号外——今天的头条！'],
  warden: ['红灯停绿灯行——过马路看车！'],
};

/* 昵称：给行人一个接地气的称呼（老张 / 小李 / 陈姐 / 王哥…） */
const SURNAMES = '赵钱孙李周吴郑王冯陈卫蒋沈韩杨朱秦许何吕施张孔曹严华金魏陶姜谢邹喻'.split('');

/* ═══════════════════════════ 3D 气泡（Sprite 池） ═══════════════════════════ */
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}

class Bubble {
  constructor(scene) {
    this.canvas = document.createElement('canvas'); this.canvas.width = 512; this.canvas.height = 176;
    this.g = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, opacity: 1 });
    this.sp = new THREE.Sprite(this.mat); this.sp.visible = false; this.sp.renderOrder = 9; this.sp.frustumCulled = false;
    this.sp.scale.set(2.3, 0.79, 1);
    scene.add(this.sp);
    this.free = true; this.age = 0; this.life = 0; this.maxLife = 1; this.pop = 0;
  }
  _wrap(text, maxW, maxLines, size0) {
    const g = this.g;
    for (let size = size0; size >= 19; size -= 3) {
      g.font = `bold ${size}px ${FONT}`;
      const lines = []; let cur = '';
      for (const ch of text) {
        if (g.measureText(cur + ch).width > maxW && cur.length) { lines.push(cur); cur = ch; } else cur += ch;
      }
      if (cur || !lines.length) lines.push(cur);
      if (lines.length <= maxLines) return { lines, size };
    }
    g.font = `bold 19px ${FONT}`;
    const lines = []; let cur = ''; for (const ch of text) { if (g.measureText(cur + ch).width > maxW && cur.length) { lines.push(cur); cur = ch; } else cur += ch; } lines.push(cur);
    return { lines: lines.slice(0, maxLines), size: 19 };
  }
  draw(name, text, accent) {
    const g = this.g, W = 512, H = 176, x0 = 10, y0 = 8, x1 = W - 10, y1 = 142, r = 24;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(6,11,20,0.92)'; g.strokeStyle = accent; g.lineWidth = 5;
    rr(g, x0, y0, x1 - x0, y1 - y0, r); g.fill(); g.stroke();
    // 气泡尾巴：先用底色盖掉底边中间，再描两条斜边
    g.fillStyle = 'rgba(6,11,20,0.92)'; g.beginPath(); g.moveTo(W / 2 - 18, y1 - 3); g.lineTo(W / 2, y1 + 27); g.lineTo(W / 2 + 18, y1 - 3); g.closePath(); g.fill();
    g.strokeStyle = accent; g.beginPath(); g.moveTo(W / 2 - 18, y1); g.lineTo(W / 2, y1 + 27); g.lineTo(W / 2 + 18, y1); g.stroke();
    // 姓名（强调色）
    g.textAlign = 'left'; g.textBaseline = 'middle';
    const nm = name.length > 12 ? name.slice(0, 12) + '…' : name;
    g.font = `bold 24px ${FONT}`; g.fillStyle = accent;
    g.fillText(nm, 32, 35);
    // 台词
    const fit = this._wrap(text, W - 64, 3, 30);
    g.font = `bold ${fit.size}px ${FONT}`; g.fillStyle = '#f2f7ff';
    const lh = fit.size + 4, total = fit.lines.length * lh, ys = 70 + Math.max(0, (4 - fit.lines.length) * 0.5 * lh) - (fit.lines.length > 2 ? 6 : 0);
    for (let i = 0; i < fit.lines.length; i++) g.fillText(fit.lines[i], 32, ys + i * lh);
    this.tex.needsUpdate = true;
  }
  show(x, y, z, name, text, accent, life) {
    this.draw(name, text, accent);
    this.sp.position.set(x, y, z); this.sp.visible = true; this.mat.opacity = 0;
    this.free = false; this.age = 0; this.life = life; this.maxLife = life; this.pop = 0;
  }
  tick(dt) {
    if (this.free) return;
    this.age += dt;
    if (this.age >= this.life) { this.free = true; this.sp.visible = false; return; }
    this.pop = Math.min(0.16, this.pop + dt);
    const k = this.pop / 0.16;
    const sc = 0.72 + 0.28 * (1 - (1 - k) * (1 - k)) + Math.sin(k * Math.PI) * 0.05;
    this.sp.scale.set(2.3 * sc, 0.79 * sc, 1);
    const fadeIn = Math.min(1, this.age / 0.14), fadeOut = Math.min(1, (this.life - this.age) / 0.28);
    this.mat.opacity = Math.max(0, Math.min(fadeIn, fadeOut));
  }
  release() { this.free = true; this.sp.visible = false; }
  tint(a) { this.sp.position.x = a.x; this.sp.position.y = a.y; this.sp.position.z = a.z; }
}

/* ═══════════════════════════ 颜色 ═══════════════════════════ */
const ARCH_COLOR = {
  foodstall: '#ffb454', vendor: '#ff8fb8', beggar: '#c9a37a', busker: '#c58fff', shoeshine: '#e8b070', news: '#7fd6ff',
  fortune: '#b9a8ff', painter: '#ffd27a', photo: '#8fe4ff', warden: '#ff9a45', courier: '#ffa040', dogwalker: '#9be88a',
  police: '#7ab8ff', soldier: '#9fd08a', guard: '#7fb3e0', medic: '#7dffd0', pharmacist: '#7dffd0', scholar: '#a8d4ff',
  mechanic: '#ffc46a', chef: '#ffd6a0', clerk: '#8fe0d0', postal: '#ffe08a', fitness: '#9be88a', student: '#ffe97a', driver: '#ffd27a', worker: '#ffb980', citizen: '#9fe8ff',
};
const WALK_COLORS = ['#9fe8ff', '#ffd27a', '#b9f0a8', '#ffb0c8', '#d0c0ff', '#ffcf9a', '#a8e4ff'];

/* ═══════════════════════════ 社交系统 ═══════════════════════════ */
export function createNpcSocial({ npcs, map, player, hud, sfx, engine, getCtx, maxBubbles = 12 }) {
  const scene = engine && engine.scene;
  const bubbles = []; for (let i = 0; i < Math.max(4, maxBubbles); i++) bubbles.push(new Bubble(scene));
  const active = [];    // 正在进行的双人对话
  const solos = [];     // 单人独白（接电话 / 招呼 / 吆喝）
  const stats = { started: 0, pass: 0, visit: 0, banter: 0, phone: 0, greet: 0, hawk: 0, approaches: 0, arrived: 0, lines: 0, heard: 0, coins: 0, bubbles: 0, cancelled: 0 };
  let radius = 46, maxConv = 4, seq = 0, tNow = 0, scanT = 0.8, lastHud = -99, lastPhone = -99;
  const ctxFn = typeof getCtx === 'function' ? getCtx : () => ({});

  const archOf = (n) => {
    if (!n) return 'citizen';
    if (n._arch) return n._arch;
    if (npcs.interact && npcs.interact.archOf) { try { n._arch = npcs.interact.archOf(n); return n._arch; } catch (e) {} }
    return 'citizen';
  };
  const nickOf = (n) => {
    if (n._nick) return n._nick;
    const s = SURNAMES[Math.floor(Math.random() * SURNAMES.length)];
    const role = n.role || '路人'; const r = Math.random();
    let nk;
    if (/学生/.test(role)) nk = '小' + s;
    else if (/游客/.test(role)) nk = s + '先生';
    else if (r < 0.36) nk = '老' + s;
    else if (r < 0.62) nk = '小' + s;
    else if (r < 0.82) nk = s + '姐';
    else nk = s + '哥';
    n._nick = nk; return nk;
  };
  const dispName = (n) => {
    const role = n.role || '路人';
    if (n.job || (n.kind && n.kind !== 'walk')) return role;
    return `${nickOf(n)}·${role}`;
  };
  const colorOf = (n) => {
    if (n.job || (n.kind && n.kind !== 'walk')) { const a = archOf(n); return ARCH_COLOR[a] || '#9fe8ff'; }
    const role = n.role || '';
    if (/学生/.test(role)) return '#ffe97a';
    if (/上班|白领|职员/.test(role)) return '#9fd0ff';
    if (/工人|快递|骑手|外卖/.test(role)) return '#ffb980';
    if (/游客/.test(role)) return '#ffb0c8';
    if (/士兵|军人/.test(role)) return '#b6e09a';
    return WALK_COLORS[(nickOf(n).charCodeAt(0) + role.length) % WALK_COLORS.length];
  };

  function takeBubble() {
    for (const b of bubbles) if (b.free) return b;
    return null;
  }

  function headTop(n) {
    const y = (n.r.y || 0), k = n.kind;
    if (k === 'ground') return y + 0.98;
    if (k === 'stool') return y + 1.26;
    if (k === 'sit') return y + 1.32;
    return y + 1.9;
  }

  /* ─────────── 话题选择 ─────────── */
  function ctxNow() { try { return ctxFn() || {}; } catch (e) { return {}; } }

  function passLines(a, b, ctx) {
    const ra = a.role || '', rb = b.role || '';
    const both = ra + rb;
    if (/学生/.test(ra) && /学生/.test(rb)) return rnd(PASS.student);
    if (/工人|司机|快递|搬运|渔民|地勤|采石|装卸|护林|运维|巡检|装修/.test(ra) && /工人|司机|快递|搬运|渔民|地勤|采石|装卸|护林|运维|巡检|装修/.test(rb)) return rnd(PASS.worker);
    if (/上班|职员|白领|办公|银行|柜员/.test(ra) && /上班|职员|白领|办公|银行|柜员/.test(rb)) return rnd(PASS.office);
    if (/游客/.test(ra) || /游客/.test(rb)) return rnd(PASS.tourist);
    if (/运动员|教练|球员|救生/.test(both)) return rnd(PASS.sport);
    // 动态城市状态优先（约 35% 概率）
    const dyn = [];
    if (ctx.wanted > 0) dyn.push(PASS.cityWanted);
    if (ctx.down) dyn.push(PASS.cityDown);
    if (ctx.trainMoving) dyn.push(PASS.cityTrain);
    if (ctx.rain) dyn.push(PASS.cityRain); else dyn.push(PASS.citySunny);
    if (dyn.length && chance(0.35)) return rnd(rnd(dyn));
    const h = ctx.hour != null ? ctx.hour : new Date().getHours();
    if (h >= 5 && h < 10) { if (chance(0.4)) return rnd(PASS.morning); }
    else if (h >= 11 && h < 14) { if (chance(0.35)) return rnd(PASS.lunch); }
    else if (h >= 17 && h < 20) { if (chance(0.35)) return rnd(PASS.evening); }
    else if (h >= 22 || h < 5) { if (chance(0.45)) return rnd(PASS.night); }
    const pool = [PASS.friends, PASS.friends, PASS.neighbor, PASS.food, PASS.directions, PASS.friends, PASS.weekend, PASS.hobby, PASS.tech, PASS.sport, PASS.argue, PASS.friends];
    return rnd(rnd(pool));
  }

  function visitLines(w, s, ctx) {
    const arch = archOf(s);
    const job = s.job;
    if (job && VISIT[job]) return rnd(VISIT[job]);
    if (arch === 'foodstall' && job && VISIT[job]) return rnd(VISIT[job]);
    if (VISIT[arch]) return rnd(VISIT[arch]);
    if (/摊|老板|店主/.test(s.role || '')) return rnd(VISIT._default);
    // 动态：行人问路 / 聊城市
    if (ctx.wanted > 0 && chance(0.3)) return rnd(PASS.cityWanted);
    return rnd(VISIT.citizen);
  }

  /* ─────────── 双人对话 ─────────── */
  function startConv(a, b, kind, lines) {
    if (!a || !b || a === b || !lines || !lines.length) return null;
    const conv = { id: ++seq, a, b, kind, lines, i: -1, t: 0, nextT: 0.25, dur: 0.8, speaking: -1, lineEnd: 0, bub: [null, null], heard: -1 };
    let tt = 0.25; for (const L of lines) tt += Math.max(1.9, Math.min(3.8, 1.35 + L[1].length * 0.085)) + 0.3;
    conv.dur = tt + 0.5;
    a.talk = { conv, side: 0, partner: b }; b.talk = { conv, side: 1, partner: a };
    a.approach = null; b.approach = null; a.solo = null; b.solo = null; a.pause = 0; b.pause = 0;
    active.push(conv); stats.started++; stats[kind] = (stats[kind] || 0) + 1;
    return conv;
  }

  function endConv(conv) {
    const i = active.indexOf(conv); if (i >= 0) active.splice(i, 1);
    for (const n of [conv.a, conv.b]) {
      if (n && n.talk && n.talk.conv === conv) { n.talk = null; n.pause = 0.25 + Math.random() * 0.55; }
    }
    for (const b of conv.bub) if (b && !b.free && b.life - b.age > 0.3) b.life = b.age + 0.3;
  }

  function stepConv(conv, dt, t) {
    const a = conv.a, b = conv.b, ra = a.r, rb = b.r;
    if (!ra.alive || !rb.alive || a.ride || b.ride || a.board || b.board || Math.abs((ra.y || 0) - (rb.y || 0)) > 2.4 || Math.hypot(a.x - b.x, a.z - b.z) > 6) { endConv(conv); stats.cancelled++; return; }
    conv.t += dt;
    if (conv.t >= conv.dur) { endConv(conv); return; }
    while (conv.i + 1 < conv.lines.length && conv.nextT <= conv.t) {
      conv.i++;
      const L = conv.lines[conv.i], side = L[0], text = L[1];
      const sp = side === 0 ? a : b;
      const dur = Math.max(1.9, Math.min(4.0, 1.35 + text.length * 0.085));
      conv.speaking = side; conv.lineEnd = conv.t + dur; conv.lineEndAbs = t + dur; conv.nextT = conv.t + dur + 0.3 + Math.random() * 0.22;
      const old = conv.bub[side]; if (old && !old.free) old.life = Math.min(old.life, old.age + 0.22);
      const nb = takeBubble();
      if (nb) { nb.show(sp.x, headTop(sp) + 0.42, sp.z, dispName(sp), text, colorOf(sp), dur + 0.26); conv.bub[side] = nb; stats.bubbles++; }
      stats.lines++;
      // 玩家在旁 → HUD 旁听（节流，不刷屏）
      const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
      if (hud && hud.notify && t - lastHud > 4.2 && Math.hypot(player.pos.x - mx, player.pos.z - mz) < 7.5 && Math.abs((player.pos.y || 0) - (ra.y || 0)) < 2.4) {
        lastHud = t; stats.heard++;
        hud.notify(`💬 ${dispName(a)} → ${dispName(b)}：「${text}」`, 'info');
      }
    }
    // 气泡离玩家太远就淡出（省得远处一堆 sprite 抢渲染）
    for (const bb of conv.bub) if (bb && !bb.free && Math.hypot(bb.sp.position.x - player.pos.x, bb.sp.position.z - player.pos.z) > radius + 8) bb.life = Math.min(bb.life, bb.age + 0.2);
    // 乞丐收钱的小音效
    if (conv.kind === 'visit' && conv.i >= 0 && conv.i !== conv.heard) {
      conv.heard = conv.i;
      const sp = conv.lines[conv.i][0] === 0 ? a : b;
      if (sp.job === 'beggar' && /行行好|赏口/.test(conv.lines[conv.i][1]) === false && /硬币|纸币|钞票/.test(conv.lines[conv.i][1])) {
        stats.coins++;
        if (sfx && sfx.play) sfx.play('pickup', { vol: 0.16 });
      }
    }
  }

  /* ─────────── 单人独白（电话 / 招呼 / 吆喝） ─────────── */
  function startSolo(n, kind, lines, t, gap = 0.22) {
    let dur = 0.5; for (const tx of lines) dur += Math.max(1.7, Math.min(3.4, 1.25 + tx.length * 0.08)) + gap;
    n.solo = { kind, lines, i: -1, nextT: 0.15, t: 0, dur, bub: null, gap };
    solos.push(n); stats[kind] = (stats[kind] || 0) + 1;
  }
  function endSolo(n) {
    const i = solos.indexOf(n); if (i >= 0) solos.splice(i, 1);
    if (n.solo && n.solo.bub && !n.solo.bub.free) { const b = n.solo.bub; b.life = Math.min(b.life, b.age + 0.25); }
    n.solo = null;
  }
  function stepSolo(n, dt, t) {
    const s = n.solo, r = n.r;
    if (!s) return;
    if (!r.alive || n.ride || n.board || n.talk) { endSolo(n); return; }
    s.t += dt;
    while (s.i + 1 < s.lines.length && s.nextT <= s.t) {
      s.i++;
      const text = s.lines[s.i];
      const dur = Math.max(1.8, Math.min(3.6, 1.3 + text.length * 0.08));
      s.lineEnd = s.t + dur; s.lineEndAbs = t + dur; s.nextT = s.t + dur + s.gap;
      if (s.bub && !s.bub.free) s.bub.life = Math.min(s.bub.life, s.bub.age + 0.2);
      const nb = takeBubble();
      if (nb) { nb.show(n.x, headTop(n) + 0.42, n.z, dispName(n), text, colorOf(n), dur + 0.25); s.bub = nb; stats.bubbles++; }
      stats.lines++;
    }
    if (s.bub && !s.bub.free) s.bub.tint({ x: n.x, y: headTop(n) + 0.42, z: n.z });   // 边走边打的电话 → 气泡跟着人走
    if (s.t >= s.dur) endSolo(n);
  }

  /* ─────────── 选址：摊位前的站位 ─────────── */
  function frontSpot(s, w) {
    const baseY = s.r.y || 0;
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    let best = null, bd = 1e9;
    for (let a = 0; a < 12; a++) {
      const ang = a / 12 * TAU, ux = Math.cos(ang), uz = Math.sin(ang);
      const front = ux * fx + uz * fz;
      if (front < -0.25) continue;
      for (const rr2 of [1.45, 1.85, 2.3, 2.8]) {
        const x = s.x + ux * rr2, z = s.z + uz * rr2;
        const q = { x, y: baseY, z };
        if (map.collideXZ) map.collideXZ(q, 0.36, 1.75, 0.42);
        if (Math.hypot(q.x - x, q.z - z) > 0.04) continue;
        if (map.floorHeight) { const fy = map.floorHeight(x, z, 0.3, baseY + 0.5); if (fy > -1000 && Math.abs(fy - baseY) > 0.5) continue; }
        const dw = Math.hypot(w.x - x, w.z - z);
        const sc = dw + rr2 * 0.9 - front * 0.7;
        if (sc < bd) { bd = sc; best = { x: q.x, z: q.z }; }
        break;
      }
    }
    return best;
  }

  function activeNear(pos, r = radius) {
    let c = 0; const r2 = r * r;
    for (const cv of active) { const mx = (cv.a.x + cv.b.x) * 0.5 - pos.x, mz = (cv.a.z + cv.b.z) * 0.5 - pos.z; if (mx * mx + mz * mz < r2) c++; }
    return c;
  }

  /* ─────────── 扫描 ①：行人碰头搭话 ─────────── */
  function scanPass(t) {
    const p = player.pos, py = p.y || 0, R2 = radius * radius;
    const cands = [];
    for (const n of npcs.npcs) {
      if (n.kind !== 'walk' || n.talk || n.approach || n.solo || n.ride || n.board || !n.r.alive) continue;
      if ((n.chatCd || 0) > t) continue;
      const dx = n.x - p.x, dz = n.z - p.z; if (dx * dx + dz * dz > R2) continue;
      if (Math.abs((n.r.y || 0) - py) > 3) continue;
      cands.push(n);
    }
    if (cands.length < 2) return;
    for (let i = 0; i < cands.length; i++) for (let j = i + 1; j < cands.length; j++) {
      const a = cands[i], b = cands[j];
      if (Math.abs((a.r.y || 0) - (b.r.y || 0)) > 1.6) continue;
      const dx = a.x - b.x, dz = a.z - b.z;
      if (dx * dx + dz * dz > 2.8 * 2.8) continue;
      if (!chance(0.6)) continue;
      if (activeNear(p) >= maxConv) return;
      const conv = startConv(a, b, 'pass', passLines(a, b, ctxNow()));
      if (conv) { a.chatCd = t + 26 + Math.random() * 22; b.chatCd = t + 22 + Math.random() * 20; return; }
    }
  }

  /* ─────────── 扫描 ②：行人串门去找摊主 / 乞丐 / 艺人…… ─────────── */
  function scanVisit(t) {
    const p = player.pos, py = p.y || 0, R2 = radius * radius;
    let best = null, bestScore = -1;
    for (const s of npcs.npcs) {
      if (s.kind === 'walk' || s.kind === 'sit' || s.talk || s.solo || s.approach || s.ride || s.board || !s.r.alive) continue;
      if (!s.job) continue;                            // 街头职业点位（户外，能走到跟前）
      if ((s.chatCd || 0) > t) continue;
      const dx = s.x - p.x, dz = s.z - p.z; if (dx * dx + dz * dz > R2) continue;
      if (Math.abs((s.r.y || 0) - py) > 3) continue;
      let w = null, wd = 17 * 17;
      for (const w0 of npcs.npcs) {
        if (w0.kind !== 'walk' || w0.talk || w0.approach || w0.solo || w0.ride || w0.board || !w0.r.alive) continue;
        if ((w0.chatCd || 0) > t) continue;
        if (Math.abs((w0.r.y || 0) - (s.r.y || 0)) > 1.0) continue;
        const d2 = (w0.x - s.x) ** 2 + (w0.z - s.z) ** 2; if (d2 < 2.3 * 2.3 || d2 > wd) continue;
        w = w0; wd = d2;
      }
      if (!w) continue;
      const score = 1 / (1 + wd) + (s.role && /摊|老板/.test(s.role) ? 0.25 : 0);
      if (score > bestScore) { bestScore = score; best = [s, w]; }
    }
    if (!best) return;
    if (!chance(0.75)) return;
    if (activeNear(p) >= maxConv) return;
    const [s, w] = best;
    const spot = frontSpot(s, w);
    if (!spot) { s.chatCd = t + 24; return; }
    w.approach = { x: spot.x, z: spot.z, s, t: 0 };
    w.chatCd = t + 26 + Math.random() * 12; s.chatCd = t + 16 + Math.random() * 10;
    w.pause = 0; stats.approaches++;
  }

  function checkArrivals(t) {
    for (const n of npcs.npcs) {
      const ap = n.approach; if (!ap) continue;
      const s = ap.s;
      if (!s || !s.r.alive || s.talk || n.talk || !n.r.alive || n.ride || n.board) { n.approach = null; continue; }
      const d = Math.hypot(n.x - ap.x, n.z - ap.z), ds = Math.hypot(n.x - s.x, n.z - s.z);
      if (d < 1.0 || ds < 1.95) {
        n.approach = null; stats.arrived++;
        if (activeNear(player.pos) < maxConv && Math.abs((n.r.y || 0) - (s.r.y || 0)) < 1.6) startConv(n, s, 'visit', visitLines(n, s, ctxNow()));
        else { s.chatCd = t + 6; n.chatCd = t + 8; n.pause = 0.2; }
      } else if (ap.t > 11) { n.approach = null; n.pause = 0.25; n.chatCd = t + 10; }
    }
  }

  /* ─────────── 扫描 ②b：邻摊唠嗑（两个固定岗位的职业 NPC 相距 3.4m 内，隔摊聊几句） ─────────── */
  function scanBanter(t) {
    const p = player.pos, py = p.y || 0, R2 = radius * radius;
    const list = [];
    for (const n of npcs.npcs) {
      if (!n.job || n.kind === 'walk' || n.talk || n.solo || n.approach || n.ride || n.board || !n.r.alive) continue;
      if ((n.chatCd || 0) > t) continue;
      const dx = n.x - p.x, dz = n.z - p.z; if (dx * dx + dz * dz > R2) continue;
      if (Math.abs((n.r.y || 0) - py) > 3) continue;
      list.push(n);
    }
    if (list.length < 2) return;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (Math.abs((a.r.y || 0) - (b.r.y || 0)) > 1.0) continue;
      const dx = a.x - b.x, dz = a.z - b.z; if (dx * dx + dz * dz > 4.2 * 4.2) continue;
      if (!chance(0.35)) continue;
      if (activeNear(p) >= maxConv) return;
      const conv = startConv(a, b, 'banter', rnd(BANTER));
      if (conv) { a.chatCd = t + 30 + Math.random() * 20; b.chatCd = t + 26 + Math.random() * 18; return; }
    }
  }

  /* ─────────── 扫描 ③：接电话 / 跟玩家打招呼 / 摊主吆喝 ─────────── */
  function scanPhone(t) {
    if (t - lastPhone < 5) return;
    if (solos.length >= (maxConv + 1)) return;
    const p = player.pos, R2 = radius * radius;
    const cands = [];
    for (const n of npcs.npcs) {
      if (n.kind !== 'walk' || n.job || n.talk || n.approach || n.solo || n.ride || n.board || !n.r.alive) continue;
      if ((n.chatCd || 0) > t) continue;
      const dx = n.x - p.x, dz = n.z - p.z; const d2p = dx * dx + dz * dz; if (d2p > R2 * 0.9 || d2p < 16) continue;
      if (Math.abs((n.r.y || 0) - (p.y || 0)) > 3) continue;
      cands.push(n);
    }
    if (!cands.length) return;
    const n = rnd(cands);
    startSolo(n, 'phone', rnd(PHONE), t);
    n.chatCd = t + 28 + Math.random() * 16; lastPhone = t;
  }

  function scanGreet(t) {
    const p = player; if (!p || !p.alive || p.inVehicle) return;
    if (t - (p._lastGreetT || -99) < 5.5) return;
    const px = p.pos.x, pz = p.pos.z, py = p.pos.y || 0;
    for (const n of npcs.npcs) {
      if (n.talk || n.solo || n.approach || n.ride || n.board || !n.r.alive || n.kind === 'sit') continue;
      if ((n.chatCd || 0) > t) continue;
      if (Math.abs((n.r.y || 0) - py) > 1.8) continue;
      const d = Math.hypot(n.x - px, n.z - pz);
      if (d > 3.1) continue;
      // 只对「面向自己」的 NPC 打招呼（或正在走来的行人）
      let line = null, kind = 'greet';
      if (n.job && HAWK[n.job] && (n.kind === 'stall' || n.kind === 'ground' || n.kind === 'perform' || n.kind === 'warden' || n.kind === 'stand')) {
        if (!chance(0.45)) continue;
        line = rnd(HAWK[n.job]); kind = 'hawk';
      } else if (n.kind === 'walk' || n.kind === 'stand') {
        if (!chance(0.4)) continue;
        const h = new Date().getHours();
        const arr = h >= 5 && h < 10 ? GREET.morning : (h >= 11 && h < 14 ? GREET.noon : (h >= 17 && h < 20 ? GREET.evening : (h >= 22 || h < 5 ? GREET.night : GREET.afternoon)));
        line = rnd(arr);
        const role = n.role || '';
        if (/游客/.test(role)) line = rnd(['欢迎来玩！', '这城晚上更好看！']);
        else if (/学生/.test(role)) line = rnd(['放学啦？', '同学好！']);
        else if (/士兵|军人/.test(role)) line = '同志好！';
      } else continue;
      p._lastGreetT = t;
      startSolo(n, kind, [line], t, 0.1);
      n.chatCd = t + 22 + Math.random() * 10;
      return;
    }
  }

  /* ─────────── 主循环 ─────────── */
  function update(dt, t) {
    tNow = t;
    for (const b of bubbles) b.tick(dt);
    for (let i = active.length - 1; i >= 0; i--) stepConv(active[i], dt, t);
    for (let i = solos.length - 1; i >= 0; i--) { const n = solos[i]; if (n) stepSolo(n, dt, t); }
    if (!player || !player.alive) return;
    scanT -= dt;
    if (scanT > 0) return;
    scanT = 0.5;
    checkArrivals(t);
    scanPass(t);
    scanBanter(t);
    scanVisit(t);
    scanPhone(t);
    scanGreet(t);
  }

  function setQuality(k) {
    if (k === 'cpu') { radius = 26; maxConv = 2; } else { radius = 46; maxConv = 4; }
  }
  function reset() {
    for (const c of active.slice()) endConv(c);
    active.length = 0;
    for (const n of solos.slice()) { if (n && n.solo) endSolo(n); }
    solos.length = 0;
    for (const n of npcs.npcs) { n.talk = null; n.solo = null; n.approach = null; n.chatCd = 0; }
    for (const b of bubbles) b.release();
  }
  // 测试钩子：强制让玩家附近两个可用 NPC 开始对话
  function debugChatNear(kind = 'pass') {
    const p = player.pos;
    const list = npcs.npcs.filter((n) => n.r.alive && !n.talk && !n.ride && !n.board && n.kind !== 'sit' && n.kind !== 'ground' && Math.abs((n.r.y || 0) - (p.y || 0)) < 3.2 && Math.hypot(n.x - p.x, n.z - p.z) < radius);
    let a = null, b = null;
    for (const n of list) {
      if (!a && n.kind === 'walk' && !n.job) a = n;
      else if (!b && n !== a && (kind === 'visit' ? !!n.job : n.kind === 'walk')) b = n;
    }
    if (!a || !b) { const ws = list.filter((n) => n.kind === 'walk'); if (ws.length >= 2) { a = a || ws[0]; b = b || ws[1]; } }
    if (!a || !b) return null;
    return startConv(a, b, kind, kind === 'visit' ? visitLines(a, b, ctxNow()) : passLines(a, b, ctxNow()));
  }

  return { update, setQuality, reset, debugChatNear, stats, active, bubbles, solos, get radius() { return radius; }, get maxConv() { return maxConv; } };
}
