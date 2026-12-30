// v1.9：职业（兵种）系统 —— 5 个职业，各自有专属技能（按 X）、可用武器范围、不同的初始武器
// 联机时服务端按同一份白名单校验购买（server.js 里的 ROLE_WEAPONS 与这里保持一致）
// v3.7：新增 10 把枪（双持贝瑞塔/92G/短剑/MP5SD/截短霰弹/SPAS-12/HK416/AK-74M/M82/PKM）+ 4 种手雷（破片/震撼/燃烧弹/诱饵）；C4 不限职业（T 专属）
export const ROLES = {
  assault: {
    id: 'assault', name: '突击兵', icon: '⚔', color: '#ff8a4c',
    desc: '正面突破 · 步枪 / 全部手枪 / 投掷物',
    weapons: ['ak47', 'm4a4', 'galil', 'famas', 'ak74m', 'hk416', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'p92', 'dualberettas', 'he', 'frag', 'flash', 'stun', 'smoke', 'molotov', 'incendiary', 'decoy', 'gas', 'cryo'],
    start: { T: { primary: 'galil', nades: {} }, CT: { primary: 'famas', nades: {} } },
    skill: { name: '疾风冲刺', cd: 25, dur: 5, desc: '5 秒内移速 +35%，换弹 / 切枪速度 +35%' },
  },
  sniper: {
    id: 'sniper', name: '狙击手', icon: '◎', color: '#9fe8ff',
    desc: '远程狙杀 · 狙击枪 / 手枪 / 部分投掷物',
    weapons: ['ssg08', 'awp', 'm82', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'p92', 'dualberettas', 'he', 'frag', 'flash', 'stun', 'smoke', 'decoy', 'gas', 'cryo'],
    start: { T: { primary: 'ssg08', nades: {} }, CT: { primary: 'ssg08', nades: {} } },
    skill: { name: '屏息凝神', cd: 20, dur: 6, desc: '6 秒内扩散与后坐力 -70%，移速 -40%' },
  },
  medic: {
    id: 'medic', name: '医疗兵', icon: '✚', color: '#7cf0a0',
    desc: '战场续航 · 冲锋枪 / 手枪 / 烟雾 · 闪光',
    weapons: ['mp9', 'mac10', 'mp5', 'p90', 'vector', 'mp5sd', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'p92', 'dualberettas', 'flash', 'stun', 'smoke', 'incendiary', 'decoy', 'gas', 'cryo'],
    start: { T: { primary: 'mac10', nades: { flash: 1 } }, CT: { primary: 'mp9', nades: { flash: 1 } } },
    skill: { name: '战地急救', cd: 40, dur: 0, desc: '立即恢复 50 点生命（生命已满时不可用）' },
  },
  breacher: {
    id: 'breacher', name: '爆破兵', icon: '✹', color: '#ffb02e',
    desc: '攻坚破点 · 霰弹枪 / 机枪 / 投掷物',
    weapons: ['nova', 'mag7', 'xm1014', 'spas12', 'sawedoff', 'm249', 'negev', 'pkm', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'p92', 'dualberettas', 'he', 'frag', 'flash', 'stun', 'smoke', 'molotov', 'incendiary', 'decoy', 'gas', 'cryo'],
    start: { T: { primary: 'nova', nades: { he: 1 } }, CT: { primary: 'mag7', nades: { he: 1 } } },
    skill: { name: '高爆改装', cd: 22, dur: 8, desc: '8 秒内投出的下一颗高爆手雷伤害 +60%、范围 +30%（需背包里有 HE）' },
  },
  scout: {
    id: 'scout', name: '侦察兵', icon: '◈', color: '#b58cff',
    desc: '情报渗透 · 冲锋枪 / 轻狙 / 烟雾 · 闪光',
    weapons: ['mp5', 'mp9', 'mac10', 'p90', 'vector', 'mp5sd', 'ssg08', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'p92', 'dualberettas', 'flash', 'stun', 'smoke', 'decoy', 'gas', 'cryo'],
    start: { T: { primary: 'mp5', nades: { smoke: 1 } }, CT: { primary: 'mp5', nades: { flash: 1 } } },
    skill: { name: '红外扫描', cd: 30, dur: 8, desc: '8 秒内 35m 内的敌人与警员在雷达上全部显形（无需视线）' },
  },
};

export const ROLE_ORDER = ['assault', 'sniper', 'medic', 'breacher', 'scout'];
export const DEFAULT_ROLE = 'assault';