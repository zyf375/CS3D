// v4.13：NPC 交易系统 —— 街头 NPC 随身摊
// v4.32：新增 16 种街头职业货摊（煎饼 / 烤串 / 奶茶 / 水果 / 鲜花 / 旧书 / 纪念品 / 乞丐 / 卖唱 / 擦鞋 / 卖报 / 算命 / 画师 / 协管 / 摄影 / 外卖）
//        + 通用「打赏 / 施舍 / 算一卦 / 画一张」tip 交互（扣钱、加交情、首次回赠物品）
// · 按身份（roleCat）分配不同货摊：军品摊 / 医药箱 / 五金工具摊 / 数码情报摊 / 小吃饮品摊 / 杂货摊 / 学生文具摊 / 运动装备摊
// · 每个 NPC 有独立库存（限量）、现金钱包（买卖动态增减）、交情等级（买得越多折扣越大、卖得越贵）
// · 购买走 player.payMoney + Inventory；出售走 Inventory 移除 + player.earnMoney（单人 / 联机均由 player 接口处理）
// · 面板可请 NPC「上车 / 下车」（由 main.js 注入 onInvite / onDismount → npc.js）
import { ITEMS, RARITY } from './items.js';
import { roleCat } from './shop_theme.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const REP_NAMES = ['陌生', '点头之交', '熟客', '老铁'];
const REP_BUY = [1, 0.95, 0.9, 0.85];        // 买他的货：交情越好越便宜
const REP_SELL = [1, 1.05, 1.1, 1.15];
const CASH_CAP = 15000;   // 货摊钱包上限（要收得起金条 $5250）       // 卖给他：交情越好回收价越高

/* ── 按身份分类的货摊模板 ── */
const TEMPLATES = {
  guard: {
    key: 'armory', title: '军品 · 弹药摊', accent: '#7fb2ff', emoji: '🎖',
    desc: '退伍老兵支的军品摊：弹药箱、防弹插板和战术耗材，货真价实。',
    stock: ['ammo_556', 'ammo_762', 'ammo_9mm', 'ammo_12g', 'armor_plate', 'painkiller', 'adrenaline', 'glider', 'stim'],
    buyMul: 0.98, sellMul: 0.92, cash: 1500, restock: 55,
    lines: ['要子弹还是插板？都是正经渠道来的。', '这件防弹插板，挡过两回。（拍了拍）', '好货不便宜，便宜没好货。'],
  },
  medic: {
    key: 'clinic', title: '急救 · 医药箱', accent: '#5ef0b0', emoji: '⚕',
    desc: '白大褂随身带的急救箱：止血、解毒、止痛一应俱全。',
    stock: ['bandage', 'medkit', 'antidote', 'painkiller', 'stim', 'adrenaline', 'energy_drink', 'aegis'],
    buyMul: 0.9, sellMul: 1.12, cash: 1300, restock: 50,
    lines: ['哪里不舒服？先止血再说话。', '命只有一条，急救包多备两个。', '药品按成本价给你，别声张。'],
  },
  worker: {
    key: 'hardware', title: '五金 · 建材摊', accent: '#ffb347', emoji: '🔧',
    desc: '工友的三轮车摊：建材、工具和开锁器，论件卖。',
    stock: ['wood_plank', 'sandbag', 'concrete_block', 'steel_plate', 'lockpick', 'spring_boots', 'grapple', 'ammo_12g', 'battery'],
    buyMul: 0.9, sellMul: 1.0, cash: 1200, restock: 50,
    lines: ['搭掩体？木板沙袋管够。', '这抓钩我自己焊的，结实！', '开锁器好用，别干坏事。'],
  },
  clerk: {
    key: 'digital', title: '数码 · 情报摊', accent: '#3ee6ff', emoji: '🛰',
    desc: '下班的白领/职员摆的小摊：二手数码、情报 U 盘和电子小玩意。',
    stock: ['lockpick', 'pulse_radar', 'compass', 'cloak', 'gpu', 'laptop', 'ssd', 'camera', 'intel_usb', 'burner_phone', 'sdoc'],
    buyMul: 0.95, sellMul: 1.08, cash: 1800, restock: 60, pick: 5,
    lines: ['都是“渠道货”，懂的都懂。', '这块显卡成色不错，矿老板别来砍价。', '情报这东西，有人出高价收。'],
  },
  chef: {
    key: 'food', title: '小吃 · 饮品摊', accent: '#ffd166', emoji: '🍜',
    desc: '热气腾腾的小吃摊：三明治、咖啡和能量饮料，便宜顶饱。',
    stock: ['sandwich', 'sandwich', 'coffee', 'coffee', 'energy_drink', 'bandage'],
    buyMul: 0.8, sellMul: 1.0, cash: 700, restock: 40,
    lines: ['刚出炉的三明治，来一个？', '咖啡续命，能量饮料续命加倍。', '慢慢吃，别噎着。'],
  },
  waiter: {
    key: 'food', title: '小吃 · 饮品摊', accent: '#ffd166', emoji: '🍜',
    desc: '服务员下班顺路摆的小摊：便宜管饱为主。',
    stock: ['sandwich', 'coffee', 'energy_drink', 'bandage'],
    buyMul: 0.82, sellMul: 1.0, cash: 650, restock: 40,
    lines: ['来点热乎的？', '给你打个折，别告诉老板。'],
  },
  student: {
    key: 'school', title: '学生 · 文具杂货摊', accent: '#b388ff', emoji: '🎒',
    desc: '放学路上的学生摊：文具、零食和一些“压岁钱换的宝贝”。',
    stock: ['sandwich', 'coffee', 'bandage', 'lockpick', 'compass', 'glider', 'camera', 'gold_pen', 'ssd'],
    buyMul: 0.88, sellMul: 1.02, cash: 600, restock: 50, pick: 5,
    lines: ['这个……可以便宜一点卖给你。', '我攒了好久才买的，真的能飞！', '零食是按批发价给的。'],
  },
  fitness: {
    key: 'sport', title: '运动 · 户外装备摊', accent: '#7be07b', emoji: '🏃',
    desc: '运动员/教练的装备摊：弹簧战靴、滑翔翼和能量补给。',
    stock: ['spring_boots', 'glider', 'energy_drink', 'adrenaline', 'pulse_radar', 'sandwich'],
    buyMul: 0.94, sellMul: 1.0, cash: 900, restock: 50,
    lines: ['体能是练出来的，装备是买出来的。', '弹簧战靴，跳上集装箱没问题。'],
  },
  // ── v4.32：街头职业货摊 ──
  streetfood: {
    key: 'food', title: '煎饼果子摊', accent: '#ffd34a', emoji: '🥞',
    desc: '现摊现卷的煎饼果子，加蛋加肠，趁热吃。',
    stock: ['jianbing', 'jianbing', 'tea_egg', 'tea_egg', 'candied_haw', 'mineral_water'],
    buyMul: 0.82, sellMul: 1.0, cash: 600, restock: 32,
    lines: ['要加蛋还是加肠？', '面糊刚磨的，脆饼现炸！', '趁热吃，凉了就不脆了。'],
  },
  bbq: {
    key: 'food', title: '炭火烤串摊', accent: '#ff7a3d', emoji: '🍢',
    desc: '炭火现烤，孜然管够，滋滋冒油。',
    stock: ['skewer', 'skewer', 'skewer', 'baked_potato', 'mineral_water', 'candied_haw'],
    buyMul: 0.84, sellMul: 1.0, cash: 650, restock: 30,
    lines: ['要辣不？', '刚上炉的，等两分钟！', '十块钱三串，童叟无欺。'],
  },
  drinks: {
    key: 'food', title: '手打柠檬茶 · 奶茶摊', accent: '#ffe066', emoji: '🧋',
    desc: '暴打柠檬 + 现煮珍珠，冰的热的都有。',
    stock: ['lemon_tea', 'lemon_tea', 'milk_tea', 'milk_tea', 'mineral_water', 'coffee'],
    buyMul: 0.84, sellMul: 1.0, cash: 700, restock: 28,
    lines: ['柠檬茶要少冰还是去冰？', '珍珠刚煮好，软糯弹牙！', '喝一口，续命一整天。'],
  },
  fruit: {
    key: 'food', title: '新鲜水果摊', accent: '#9be07b', emoji: '🍉',
    desc: '当季水果论个卖，也能现切装盒。',
    stock: ['apple', 'apple', 'apple', 'fruit_box', 'fruit_box', 'mineral_water'],
    buyMul: 0.85, sellMul: 1.0, cash: 550, restock: 34,
    lines: ['尝尝？甜得很！', '今早刚到的货，包甜。', '十块钱三斤，随便挑。'],
  },
  flower: {
    key: 'mixed', title: '鲜花摊', accent: '#ff9ac8', emoji: '💐',
    desc: '一束也送，包扎漂亮，送人自留都合适。',
    stock: ['flower_bouquet', 'flower_bouquet', 'flower_bouquet'],
    buyMul: 0.9, sellMul: 1.05, cash: 500, restock: 45,
    lines: ['买束花吧，送女朋友准没错。', '今早刚到的玫瑰，还带着露水。', '一束也送，包扎得漂漂亮亮。'],
  },
  books: {
    key: 'mixed', title: '旧书摊', accent: '#d9b98a', emoji: '📖',
    desc: '五块钱起，运气好能淘到绝版。',
    stock: ['old_book', 'old_book', 'vintage_mag', 'newspaper', 'doc_folder', 'postcard'],
    buyMul: 0.9, sellMul: 1.1, cash: 450, restock: 48,
    lines: ['随便翻，翻到就是缘分。', '这本绝版了，就剩这一本。', '读书人，给你算便宜点。'],
  },
  souvenir: {
    key: 'mixed', title: '城市纪念品摊', accent: '#4fd0ff', emoji: '🎁',
    desc: '明信片、钥匙扣、拍立得，留个念想。',
    stock: ['postcard', 'postcard', 'keychain', 'keychain', 'polaroid', 'copper_coin', 'lucky_charm'],
    buyMul: 0.92, sellMul: 1.08, cash: 600, restock: 42,
    lines: ['带个纪念品回去吧？', '明信片可以帮你寄。', '这个钥匙扣是地标限定款。'],
  },
  beggar: {
    key: 'beggar', title: '街头乞讨', accent: '#b0a898', emoji: '🙏',
    desc: '他缩在纸板上，面前放着一只豁了口的碗。',
    stock: ['newspaper'], buyMul: 1.0, sellMul: 1.0, cash: 30, restock: 70,
    tip: { label: '🙏 施舍', cost: 20, rep: 2, gift: 'copper_coin',
      lines: ['行行好……谢谢好心人！', '好人有好报，菩萨保佑你。', '终于能买个热馒头了……谢谢你。'] },
    lines: ['行行好……给口饭吃吧。', '这城市灯火通明，却没一盏是为我亮的。', '好心人，赏两个铜板吧。'],
  },
  busker: {
    key: 'beggar', title: '街头卖唱', accent: '#9b7fe0', emoji: '🎸',
    desc: '一把旧吉他，一只打开的琴盒，点歌随意打赏。',
    stock: [], buyMul: 1.0, sellMul: 1.0, cash: 20, restock: 80,
    tip: { label: '🎸 打赏点歌', cost: 30, rep: 2, gift: 'postcard',
      lines: ['这首歌送给打赏的朋友！', '谢谢老板！下一首送给你。', '有钱捧个钱场，没钱捧个人场——谢谢！'] },
    lines: ['想听什么？点首歌吧。', '感谢路过的每一位听众。', '音乐无价，打赏随缘。'],
  },
  shoeshine: {
    key: 'beggar', title: '擦鞋摊', accent: '#d9a15a', emoji: '👞',
    desc: '鞋油、马毛刷、擦鞋布，两分钟锃亮。',
    stock: ['shoeshine_kit', 'shoeshine_kit', 'mineral_water'], buyMul: 0.95, sellMul: 1.0, cash: 220, restock: 55,
    tip: { label: '👞 擦鞋', cost: 15, rep: 1,
      lines: ['坐好，鞋给我——两分钟锃亮。', '擦好了，亮得能照出人影！'] },
    lines: ['擦鞋不？五块一次。', '鞋亮人也精神。'],
  },
  news: {
    key: 'mixed', title: '报摊', accent: '#70c8ff', emoji: '📰',
    desc: '当日报纸、旧杂志、城市地图，一块布一支架。',
    stock: ['newspaper', 'newspaper', 'newspaper', 'vintage_mag', 'postcard'],
    buyMul: 0.9, sellMul: 1.0, cash: 300, restock: 36,
    lines: ['号外号外！今天的头条看看？', '报纸两块一份，杂志十块。'],
  },
  fortune: {
    key: 'beggar', title: '算命摊', accent: '#ffd34a', emoji: '🔮',
    desc: '黄布桌、签筒、八卦图，铁口直断。',
    stock: ['lucky_charm', 'lucky_charm', 'copper_coin'], buyMul: 0.95, sellMul: 1.05, cash: 260, restock: 55,
    tip: { label: '🔮 算一卦', cost: 30, rep: 2, gift: 'lucky_charm',
      lines: ['你印堂发亮，今日必有一桩横财……也可能是一顿打。', '让我掐指一算——嗯，你最近要小心背后的人。', '缘分到了，这枚平安符赠你了。'] },
    lines: ['看相、算命、测字，不准不要钱。', '这位施主，我看你骨骼清奇。'],
  },
  painter: {
    key: 'beggar', title: '人像速写摊', accent: '#d9b98a', emoji: '✏',
    desc: '画架一支，碳笔一把，十分钟画好带走。',
    stock: ['sketch', 'sketch'], buyMul: 0.95, sellMul: 1.05, cash: 320, restock: 60,
    tip: { label: '🖼 画一张', cost: 60, rep: 2, gift: 'sketch',
      lines: ['别动，十分钟就好！', '画好了——比本人帅一点，收钱。'] },
    lines: ['坐这儿别动，我给你画一张。', '十分钟，立等可取。'],
  },
  photo: {
    key: 'beggar', title: '街头快照', accent: '#9fe8ff', emoji: '📷',
    desc: '样片挂了一整板，立拍立取。',
    stock: ['polaroid', 'polaroid', 'postcard'], buyMul: 0.95, sellMul: 1.0, cash: 380, restock: 50,
    tip: { label: '📷 拍一张', cost: 25, rep: 1, gift: 'polaroid',
      lines: ['笑一个！三、二、一——咔嚓！', '立等可取，拍得不错吧？'] },
    lines: ['拍张照吗？立等可取。', '这角度好，站那儿别动。'],
  },
  warden: {
    key: 'mixed', title: '交通协管', accent: '#e8752a', emoji: '🚦',
    desc: '风里雨里守在路口，劝导大家文明出行。',
    stock: ['mineral_water', 'bandage'], buyMul: 1.0, sellMul: 1.0, cash: 260, restock: 50,
    tip: { label: '🚦 送瓶水', cost: 10, rep: 1,
      lines: ['谢谢同志！站一上午嗓子都冒烟了。', '最近路口车多，过马路看信号灯！'] },
    lines: ['红灯停、绿灯行，文明出行靠大家。', '过马路请注意左右来车！'],
  },
  courier: {
    key: 'food', title: '外卖骑手', accent: '#f2c21a', emoji: '🛵',
    desc: '等单间隙靠在自己车边，保温箱里还有备用的水和干粮。',
    stock: ['mineral_water', 'energy_drink', 'coffee', 'sandwich'],
    buyMul: 0.95, sellMul: 1.0, cash: 480, restock: 30,
    lines: ['单子还没来，先歇会儿。', '跑了一天，车都得充电了。', '这单送完就下班。'],
  },
  shopper: {
    key: 'mixed', title: '杂货 · 淘宝摊', accent: '#ff9d4d', emoji: '🧺',
    desc: '路人把自己搜罗的稀罕物摆了出来：什么都有，看你运气。',
    stock: ['bandage', 'coffee', 'sandwich', 'energy_drink', 'lockpick', 'compass', 'glider', 'sky_lock', 'ammo_9mm', 'ammo_556', 'camera', 'wine', 'ssd', 'sdoc', 'doc_folder', 'keycard', 'burner_phone', 'battery', 'gold_pen', 'rolex', 'gold_bar', 'cpu', 'ring'],
    buyMul: 1.0, sellMul: 1.0, cash: 1100, restock: 55, pick: 5,
    lines: ['淘到就是赚到，自己看吧。', '这可是我走南闯北收来的。', '不买也可以看看，看看不要钱。'],
  },
};

/* 简单可复现随机（同一个 NPC 每次进游戏货物一致） */
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function makeRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class TradeSystem {
  constructor(player, hud, items, sfx) {
    this.player = player; this.hud = hud; this.items = items; this.sfx = sfx;
    this.isOpen = false; this.npc = null; this.td = null; this.tab = 'buy';
    this.onInvite = null; this.onDismount = null; this.onClose = null;
    this._traders = new Set();
    this._acc = 0;
    this._buildDom();
    // 捕获阶段拦下：面板打开时的 ESC / F / E 关闭、B 屏蔽（避免和商店 / 交互键打架）
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Escape' || e.code === 'KeyF' || e.code === 'KeyE') { e.preventDefault(); e.stopPropagation(); this.close(); return; }
      if (e.code === 'KeyB' || e.code === 'KeyI' || e.code === 'KeyH' || e.code === 'KeyZ') { e.stopPropagation(); }
    }, true);
  }

  /* ══════════════ 数据：每个 NPC 的货摊（懒生成） ══════════════ */
  ensure(n) {
    if (n.tradeD) return n.tradeD;
    const cat = roleCat(n.role) || 'shopper';
    const tpl = (n.tpl && TEMPLATES[n.tpl]) || TEMPLATES[cat] || TEMPLATES.shopper;
    const rng = makeRng(hashStr(String(n.id) + '|' + String(n.role || '')));
    let pool = tpl.stock.slice();
    const stock = [];
    const pickN = tpl.pick || pool.length;
    if (tpl.pick) {   // 从大池子里抽 pickN 种（去重）
      const seen = new Set();
      while (stock.length < pickN && pool.length) {
        const i = Math.floor(rng() * pool.length); const id = pool.splice(i, 1)[0];
        if (seen.has(id)) continue; seen.add(id);
        const d = ITEMS[id]; if (!d) continue;
        const max = this._maxStock(d, rng);
        stock.push({ id, n: 1 + Math.floor(rng() * max), max });
      }
    } else {
      for (const id of pool) {
        const d = ITEMS[id]; if (!d) continue;
        const max = this._maxStock(d, rng);
        stock.push({ id, n: Math.max(1, Math.ceil(max * (0.5 + rng() * 0.5))), max });
      }
    }
    const d = {
      tpl, stock, rep: 0, seed: rng(),
      cash: Math.round(tpl.cash * (3 + rng() * 2)),   // 摊主自有资金（×3~5）：收得起名表/金条这类贵重品
      restockT: tpl.restock * (0.6 + rng() * 0.5),
      tips: 0, gifted: false,
    };
    n.tradeD = d; this._traders.add(d);
    return d;
  }
  _maxStock(d, rng) {
    if (d.cat === 'valuable') return 1;
    const p = d.price || 0;
    if (p >= 300) return 1;
    if (p >= 100) return 2;
    return 3;
  }

  repTier(rep) { return rep >= 12 ? 3 : rep >= 7 ? 2 : rep >= 3 ? 1 : 0; }
  repLabel(rep) { const t = this.repTier(rep); return `${REP_NAMES[t]} · Lv.${Math.min(4, t + 1)}`; }
  basePrice(d) { return d.price || Math.max(1, Math.round((d.value || 0) * 1.25)); }
  buyPrice(td, id) {
    const d = ITEMS[id]; if (!d) return 0;
    return Math.max(1, Math.round(this.basePrice(d) * td.tpl.buyMul * REP_BUY[this.repTier(td.rep)]));
  }
  sellPrice(td, id) {
    const d = ITEMS[id]; if (!d) return 0;
    return Math.max(0, Math.round((d.value || 0) * td.tpl.sellMul * REP_SELL[this.repTier(td.rep)]));
  }

  /* ══════════════ 买卖判定 ══════════════ */
  canBuy(e) {
    const d = ITEMS[e.id]; if (!d) return { ok: false, why: '无此商品' };
    if (e.n <= 0) return { ok: false, why: '已售罄（等补货）' };
    if (d.charm) return { ok: false, why: '徽章不卖' };
    const price = this.buyPrice(this.td, e.id);
    if (this.player.money < price) return { ok: false, why: '金钱不足' };
    if (d.cat === 'gear') {
      const u = this.items.inv.upgrades || {};
      if (d.bagAdd && u.bag > 0) return { ok: false, why: '已装备同款背包' };
      if (d.rigAdd && u.rig > 0) return { ok: false, why: '已装备同款胸挂' };
      return { ok: true };
    }
    if (!this.items.inv.canFit(e.id, 1)) return { ok: false, why: '背包已满' };
    return { ok: true };
  }
  doBuy(idx) {
    const td = this.td; if (!td) return { ok: false };
    const e = td.stock[idx]; if (!e) return { ok: false, why: '无此商品' };
    const d = ITEMS[e.id];
    const c = this.canBuy(e); if (!c.ok) { this.sfx.play('deny', { vol: 0.6 }); this.hud.notify(c.why, 'warn'); return c; }
    const price = this.buyPrice(td, e.id);
    this.player.payMoney(price);
    if (d.cat === 'gear') {
      if (d.bagAdd) this.items.inv.expand('backpack', d.bagAdd); else if (d.rigAdd) this.items.inv.expand('rig', d.rigAdd);
    } else this.items.inv.add(e.id, 1);
    e.n -= 1;
    td.cash = Math.min(CASH_CAP, td.cash + Math.round(price * 0.55));   // 卖货回笼的现金进他钱包
    td.rep = Math.min(20, td.rep + 1);
    this.sfx.play('buy', { vol: 0.8 });
    this.hud.notify(`从「${td.tpl.title}」买下 ${d.name}（$${price}）· 交情 +1 → ${this.repLabel(td.rep)}`, 'kill');
    this.render();
    return { ok: true, price };
  }
  canSell(item) {
    const td = this.td; if (!td || !item) return { ok: false, why: '没有该物品' };
    const d = ITEMS[item.id]; if (!d) return { ok: false, why: '未知物品' };
    if (d.charm || d.cat === 'badge') return { ok: false, why: '徽章不回收' };
    const unit = this.sellPrice(td, item.id);
    if (unit <= 0) return { ok: false, why: '他不收这个' };
    const total = unit * item.n;
    if (td.cash < total) return { ok: false, why: `他现金不够（只有 $${td.cash}）`, unit, total };
    return { ok: true, unit, total };
  }
  doSell(ckey, idx) {
    const td = this.td; if (!td) return { ok: false };
    const list = this.items.inv.containers().find((x) => x.key === ckey); if (!list) return { ok: false };
    const s = list.arr[idx]; if (!s) return { ok: false, why: '物品已不存在', };
    const c = this.canSell({ id: s.id, n: s.n }); if (!c.ok) { this.sfx.play('deny', { vol: 0.6 }); this.hud.notify(c.why, 'warn'); return c; }
    const d = ITEMS[s.id];
    list.arr[idx] = null; this.items.inv.emit();
    this.player.earnMoney(c.total);
    td.cash -= c.total;
    td.rep = Math.min(20, td.rep + 1);
    this.sfx.play('buy', { vol: 0.8 });
    this.hud.notify(`把 ${d.name} ×${s.n} 卖给「${td.tpl.title}」，+$${c.total} · 交情 +1 → ${this.repLabel(td.rep)}`, 'kill');
    this.render();
    return { ok: true, gain: c.total };
  }

  /* ══════════════ 面板 ══════════════ */
  _buildDom() {
    const el = document.createElement('div');
    el.id = 'trade-panel'; el.className = 'hidden';
    el.innerHTML = `
      <div class="tr-head">
        <div class="tr-who"><span class="tr-emoji" id="tr-emoji">🛍</span><div><b id="tr-name">NPC</b><em id="tr-title">货摊</em></div></div>
        <div class="tr-chips">
          <span class="tr-chip" id="tr-rep">交情</span>
          <span class="tr-chip tr-cash" id="tr-cash">💰 $0</span>
          <span class="tr-chip tr-mine" id="tr-money">💵 你 $0</span>
        </div>
        <button type="button" id="tr-close" title="关闭（ESC / F）">✕ ESC</button>
      </div>
      <div class="tr-desc" id="tr-desc"></div>
      <div class="tr-tabs">
        <button type="button" class="buy-tab tr-tab on" data-tab="buy">🛒 买他的货</button>
        <button type="button" class="buy-tab tr-tab" data-tab="sell">💰 卖给他</button>
        <span class="tr-hint" id="tr-hint"></span>
        <button type="button" id="tr-tip" class="tr-invite tr-tipbtn hidden">🙏 打赏</button>
        <button type="button" id="tr-invite" class="tr-invite">🚗 请他上车</button>
      </div>
      <div class="tr-body" id="tr-body"></div>`;
    document.body.appendChild(el);
    this.el = {
      root: el, emoji: el.querySelector('#tr-emoji'), name: el.querySelector('#tr-name'), title: el.querySelector('#tr-title'),
      rep: el.querySelector('#tr-rep'), cash: el.querySelector('#tr-cash'), money: el.querySelector('#tr-money'),
      desc: el.querySelector('#tr-desc'), hint: el.querySelector('#tr-hint'), body: el.querySelector('#tr-body'),
      invite: el.querySelector('#tr-invite'), tip: el.querySelector('#tr-tip'), tabs: el.querySelectorAll('.tr-tab'),
    };
    el.addEventListener('click', (ev) => {
      const t = ev.target;
      if (t.closest('#tr-close')) { this.close(); return; }
      const tab = t.closest('.tr-tab'); if (tab) { this.tab = tab.dataset.tab; this.sfx.play('click', { vol: 0.5 }); this.render(); return; }
      const buy = t.closest('.tr-buy'); if (buy) { this.doBuy(parseInt(buy.dataset.i, 10)); return; }
      const sell = t.closest('.tr-sell'); if (sell) { this.doSell(sell.dataset.c, parseInt(sell.dataset.i, 10)); return; }
      if (t.closest('#tr-tip')) { this.doTip(); return; }
      if (t.closest('#tr-invite')) { this._inviteClick(); return; }
    });
  }

  open(npc) {
    if (!npc || !npc.r || !npc.r.alive) return false;
    this.npc = npc; this.td = this.ensure(npc); this.tab = 'buy'; this.isOpen = true;
    if (this.hud && this.hud.closeBuy) this.hud.closeBuy();
    this.el.root.classList.remove('hidden');
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    this.sfx.play('click', { vol: 0.6 });
    this.render();
    return true;
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false; this.el.root.classList.add('hidden');
    this.npc = null; this.td = null;
    this.sfx.play('click', { vol: 0.45 });
    if (this.onClose) this.onClose();
  }
  _inviteClick() {
    const n = this.npc; if (!n) return;
    if (n.ride) { if (this.onDismount) this.onDismount(n); }
    else if (n.noRide) { this.sfx.play('deny', { vol: 0.6 }); this.hud.notify(`${n.role || '他'}走不开，不能上车`, 'warn'); return; }
    else if (this.onInvite) this.onInvite(n);
    this.render();
  }
  /* v4.32：打赏 / 施舍 / 算一卦 / 画一张 */
  doTip() {
    const td = this.td, tip = td && td.tpl && td.tpl.tip, n = this.npc;
    if (!td || !tip || !n) return { ok: false };
    if (this.player.money < tip.cost) { this.sfx.play('deny', { vol: 0.6 }); this.hud.notify('金钱不足', 'warn'); return { ok: false, why: '金钱不足' }; }
    this.player.payMoney(tip.cost);
    td.cash = Math.min(CASH_CAP, td.cash + tip.cost);
    td.rep = Math.min(20, td.rep + (tip.rep || 1)); td.tips = (td.tips || 0) + 1;
    const line = tip.lines[Math.floor(Math.random() * tip.lines.length)];
    let got = '';
    if (tip.gift && !td.gifted && ITEMS[tip.gift] && this.items.inv.canFit(tip.gift, 1)) {
      this.items.inv.add(tip.gift, 1); td.gifted = true; got = ` · 回赠「${ITEMS[tip.gift].name} ×1」`;
    }
    this.sfx.play('buy', { vol: 0.75 });
    this.hud.notify(`「${n.role || '他'}」：${line}（-$${tip.cost}，交情 +${tip.rep || 1}${got}）`, 'kill');
    this.render();
    return { ok: true };
  }
  _updateHeader() {
    const td = this.td, n = this.npc; if (!td || !n) return;
    const E = this.el;
    E.emoji.textContent = td.tpl.emoji || '🛍';
    E.name.textContent = (n.r.info && n.r.info.name) || n.role || '路人';
    E.title.textContent = td.tpl.title;
    E.desc.textContent = `「${td.tpl.lines[Math.floor(td.seed * td.tpl.lines.length) % td.tpl.lines.length]}」 ${td.tpl.desc}`;
    E.rep.textContent = `🤝 交情：${this.repLabel(td.rep)}` + (this.repTier(td.rep) > 0 ? `（买 ${Math.round((1 - REP_BUY[this.repTier(td.rep)]) * 100)}% off · 卖 +${Math.round((REP_SELL[this.repTier(td.rep)] - 1) * 100)}%）` : '');
    E.cash.textContent = `💰 他的现金 $${td.cash}`;
    E.money.textContent = `💵 你的现金 $${Math.round(this.player.money)}`;
    // 打赏 / 施舍按钮（街头职业模板专有）
    if (E.tip) {
      const tip = td.tpl.tip;
      E.tip.classList.toggle('hidden', !tip);
      if (tip) {
        E.tip.textContent = `${tip.label} · $${tip.cost}`;
        E.tip.classList.toggle('no', this.player.money < tip.cost);
        E.tip.classList.toggle('on', this.player.money >= tip.cost);
      }
    }
    // 上车 / 下车按钮
    if (n.ride) { E.invite.textContent = '🚪 请他下车'; E.invite.classList.add('on'); E.invite.classList.remove('no'); }
    else if (n.noRide) {
      E.invite.textContent = '🚶 摊位走不开';
      E.invite.classList.add('no'); E.invite.classList.remove('on');
    } else {
      const v = this.player.inVehicle || n._nearVeh || null;   // 玩家正在车里 → 直接请他上这台车
      E.invite.textContent = v ? `🚗 请他上「${v.name}」` : '🚗 请他上车（站到车旁）';
      E.invite.classList.toggle('on', !!v);
      E.invite.classList.toggle('no', !v);
    }
    E.tabs.forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
  }

  render() {
    if (!this.isOpen || !this.td) return;
    this._updateHeader();
    const td = this.td, body = this.el.body, E = this.el;
    if (this.tab === 'buy') {
      E.hint.textContent = `货摊库存（共 ${td.stock.reduce((a, s) => a + s.n, 0)} 件）· 买得越多交情越高、价格越便宜`;
      if (!td.stock.length) {
        body.innerHTML = `<div class="buy-cat"><h5>🧺 ${esc(td.tpl.title)}</h5><div class="loot-empty">${td.tpl.tip ? `这位没有货在卖 —— 点上方「${esc(td.tpl.tip.label)}」支持一下吧` : '货摊暂时没货了，等会儿再来看看'}</div></div>`;
        return;
      }
      body.innerHTML = `<div class="buy-cat"><h5>🧺 ${esc(td.tpl.title)} · 在售</h5><div class="buy-items">` + td.stock.map((e, i) => {
        const d = ITEMS[e.id]; if (!d) return '';
        const r = RARITY[d.rarity] || { name: '', color: '#9aa7b4' };
        const price = this.buyPrice(td, e.id);
        const c = this.canBuy(e);
        const soldOut = e.n <= 0;
        return `<button type="button" class="buy-item buy-item-rc tr-buy${c.ok ? '' : ' no'}" data-i="${i}" style="--rc:${r.color}" title="${esc(c.ok ? '点击购买' : c.why)}">
          <span class="bi-name"><i class="bi-ico">${d.ico || '◆'}</i>${esc(d.name)} <span class="bi-tag" style="color:${r.color}">${esc(r.name)}</span></span>
          <span class="bi-sub"><span>${esc(d.desc || '')}</span><span class="bi-price">${soldOut ? '已售罄' : '$' + price}</span></span>
          <span class="tr-stock">${soldOut ? '⏳ 等补货' : `库存 ×${e.n}${c.ok ? '' : ' · ' + esc(c.why)}`}</span>
        </button>`;
      }).join('') + '</div></div>';
      return;
    }
    // 出售页
    const list = this.items.inv.flat().filter((it) => { const d = ITEMS[it.id]; return d && !d.charm && d.cat !== 'badge' && (d.value || 0) > 0; })
      .sort((a, b) => this.sellPrice(td, b.id) * b.n - this.sellPrice(td, a.id) * a.n);
    E.hint.textContent = `回收价按交情浮动（当前 ×${REP_SELL[this.repTier(td.rep)].toFixed(2)}）· 他手里有 $${td.cash}`;
    if (!list.length) { body.innerHTML = '<div class="loot-empty">背包里没有可以卖给他的东西 —— 去城市里搜刮箱子、保险柜，或打死敌人摸贵重品吧</div>'; return; }
    body.innerHTML = `<div class="buy-cat"><h5>🎒 你背包里能卖的（点击「出售」整组换现金）</h5><div class="sell-list">` + list.map((it) => {
      const d = ITEMS[it.id]; const r = RARITY[d.rarity] || { name: '', color: '#9aa7b4' };
      const c = this.canSell(it);
      const unit = this.sellPrice(td, it.id);
      return `<div class="loot-row sell-row" style="--rc:${r.color}">
        <span class="lr-ico">${d.ico || '◆'}</span>
        <span class="lr-name">${esc(d.name)}<em>${esc(it.cname)} · ${esc(r.name)} · 单价 $${unit}</em></span>
        <span class="lr-n">×${it.n}</span>
        <span class="lr-v">$${unit * it.n}</span>
        <button type="button" class="btn-sell tr-sell${c.ok ? '' : ' no'}" data-c="${esc(it.ckey)}" data-i="${it.idx}" title="${esc(c.ok ? '' : (c.why || ''))}">出售 $${unit * it.n}</button>
      </div>`;
    }).join('') + '</div></div>';
  }

  // 每帧由 main.js 调用：补货 / 面板打开时刷新按钮可用状态（不重建 DOM，避免打断点击）
  update(dt) {
    for (const td of this._traders) {
      td.restockT -= dt;
      if (td.restockT <= 0) {
        td.restockT = td.tpl.restock * (0.8 + Math.random() * 0.5);
        const cand = td.stock.filter((s) => s.n < s.max);
        if (cand.length) cand[Math.floor(Math.random() * cand.length)].n += 1;
      }
    }
    if (!this.isOpen || !this.td) return;
    this._acc += dt;
    if (this._acc < 0.25) return; this._acc = 0;
    const td = this.td, E = this.el;
    E.money.textContent = `💵 你的现金 $${Math.round(this.player.money)}`;
    E.cash.textContent = `💰 他的现金 $${td.cash}`;
    if (this.tab === 'buy') {
      E.body.querySelectorAll('.tr-buy').forEach((b) => {
        const e = td.stock[+b.dataset.i]; if (!e) return;
        b.classList.toggle('no', !this.canBuy(e).ok);
      });
    } else {
      E.body.querySelectorAll('.tr-sell').forEach((b) => {
        const list = this.items.inv.containers().find((x) => x.key === b.dataset.c);
        const s = list && list.arr[+b.dataset.i];
        if (!s) return;
        b.classList.toggle('no', !this.canSell({ id: s.id, n: s.n }).ok);
      });
    }
  }
}
