'use strict';
/*
 * CS3D · 局域网对战 —— 游戏服务器
 *  - 静态文件服务（public/）
 *  - WebSocket 多人联机（房间 / 20Hz 状态同步 / 伤害与击杀裁决 / 购买 / 聊天 / 投掷物广播）
 *  - v2.6：三种联机玩法 —— classic 经典团战 / tomb 寻墓模式（远古遗迹圣物争夺）/ trench 阵地战（搭建商店·复活点·掩体，攻破指挥所）
 *  - v3.0：阵地战工事大全 —— 新增 10 种可被摧毁工事（铁丝网 / HESCO / 钢铁路障 / 龙牙 / 碉堡 / 哨卡 / 哨塔 / 雷达站 / 弹药箱 / 急救站）
 *  - v3.1：功能道具大全 —— 商店 10 种功能道具 + 隐身 fx 联机同步
 *  - v3.2：P2P 网络层 —— 按 IP 记席位（命数 / 金钱 / 击杀，断线重进续接原命数，同 IP 顶号）；WebRTC 房间信令中转（rtc）；服务器改房间（/room /move · HTTP /api/move · roomchange）
 *  - v4.20：渲染剔除 + 全枪械独立建模 + 载具内饰 + 更多人物/道具 —— 新建 public/js/culling.js（CullSystem：InstancedMesh 按 96m 分块拆成独立 chunk 各自做视锥剔除、其余关闭了 frustumCulled 的静态网格恢复视锥剔除、按距离+视锥逐帧决定 visible、自适应分辨率 0.62~1.0、F10 实时统计面板）· 新建 public/js/gunmodels.js（42 把枪 42 套独立真枪建模：滑套/套筒/枪管/弹匣/握把/枪托/瞄具/消音器逐枪不同，18~129 个零件）；vehicles.js 全部道路载具新增座舱内饰套件（座椅/头枕/仪表台/中控屏/方向盘/雨刮/雾灯/挡泥板/行李架/排气/天线）；remote.js 人物造型 T 5→8 / CT 4→8 / NPC 16→24 套；citylife.js 新增可踢翻的回收垃圾桶（翻盖飞出 + 垃圾散落 + 扶正）
 *  - v4.21：T 组织产业楼 —— 新建 public/js/indbuilding.js（8 种产业据点改为真正可进入的楼房：地坪 / 墙 / 玻璃门 / 窗 / 屋顶造型 / 招牌 / 旗帜 / 光柱 / 室外道具 / 室内陈设 / 核心终端 + 碰撞盒），terror.js 接入
 *  - v4.22：CPU 极速渲染 —— engine.js detectGPU() 自动识别软件渲染并默认切到 cpu 画质档；新建 public/js/cpufast.js（Standard/Phong → Lambert 降级、点光限流 3 盏、扫描跳过不可见子树）；新建 public/js/fastworld.js（静态合批按 40m 格子烘成顶点色大网格 + 大地图三角按格拆块 + 角色远近 LOD 替身（远景单网格、原模型移出场景图）+ 动态刚体道具融成单网格 + 可破坏墙件碎后重烘 + 小物件组/可破坏件/上层楼体距离与视锥剔除）；main.js 主循环在 cpu 档对重逻辑分频（2/3 帧一次，累加 dt）；culling.js cpu 档关闭自适应分辨率**
 *  - v4.23：毒品 / 戒断系统 + 掺毒假药 + CT 补偿 —— status.js 新增 high_coke / high_meth / high_heroin / withdraw / nausea 与 DRUGS 表；items.js 新增可卡因 / 冰毒 / 海洛因 / 纳洛酮 / 掺毒止痛药（按阵营显示：T 识破 ⚠，CT 伪装成普通止痛药），T 产业楼室内加黑帮补给柜；player.js 毒瘾窗口 / 戒断到期（恶心 · 眩晕 · 掉血）· 复吸缓解 · CT 制式火力（伤害 +15% / 射速 +10% / 备弹 +40%）；copbuddy.js CT 城内警力支援（按 J 呼叫巡警跟班，最多 4 名）
 *  - v4.35：换弹动作与人物动作大升级 —— 第一人称新增 reloadanim.js（双臂持枪 + 按枪型分阶段换弹：步枪/狙击/冲锋枪/手枪抽匣→取新匣→推入→拍匣底→拉栓/套筒；霰弹逐发装填 + 泵动；RPG 装火箭弹；M79 折管装 40mm 榴弹；双持手枪下压交替；弹匣为真独立模型并从枪身弹出掉落；切枪旋转、冲刺倾枪、横移侧倾、蹲姿内收、落地缓冲）· 第三人称人物动作 2.0（remote.js _animateChar：基于位移速度的步态步频/摆腿/髋部起伏/躯干反向扭转/冲刺腾空摆臂，冲刺前倾、蹲姿、腾空/落地缓冲、换弹（flags bit5 左手摸匣→装匣→拉栓 + 枪身倾斜下压）、瞄准（bit6 双臂收拢）、开枪后坐 onShot()、转向侧倾、待机呼吸、头部随俯仰；server.js flags 掩码 0x3f→0x7f）
 *  - v4.74：作者名片「关于作者 zyf」—— 新建 public/js/authorcard.js（AUTHORCARD_VERSION = '4.74'）：作者资料 AUTHOR（代号 zyf · GitHub @zyf375 · 项目仓库 github.com/zyf375/CS3D · 简介 · 格言）/ 全屏作者名片弹窗 #ac-modal（头像徽章 + 名片信息格 + 技术栈 6 项 + 开发历程 10 个版本里程碑 + 打开 GitHub 仓库 / 复制仓库链接 / 复制作者名片）/ 设置页新增「👤 作者」页签 #author-pane / 设置 → 关于 页底部作者条（查看作者名片）/ 主菜单头部「👤 作者」按钮；F10 新增「作者」行，G._ui.author() / G._ui.openAuthor()
 *  - v4.73：操作界面 2.0 + 游戏逻辑 2.0 —— 新建 public/js/uihub.js（F1 全屏按键指南面板 + 搜索 / 4 种准星样式 × 5 色 × 描边开关 / HUD 自适应缩放 --uh-zoom + 紧凑布局 / 底部快捷按键条 / 设置→操作与声音新增「操作界面 2.0」区块 / 主菜单与暂停面板「操作指南」入口）与 public/js/logicpro.js（补齐 hud.damageNumber 伤害数字：世界坐标投影 + 对象池 28 个上浮淡出、爆头放大标黄 · 4 秒窗口连杀多杀：双杀 / 三杀 / 四杀 / 五杀 / 屠戮 + 每 3 杀连杀播报 + 阵亡清零 · 空仓 0.32s 自动换弹 · 主武器弹尽 0.55s 自动切副武器 · 低血每 20s 提醒治疗）；main.js 接线（G.uihub / G.logicpro / 帧循环 / overlayOpen / player.blocked / updatePrompt / F10 诊断行 / _ui 测试钩子）；index.html 暂停面板 2×2 四按钮；style.css 追加 v4.73 样式块
 *  - v4.72：新地图道路细节 + 统一物理 / 渲染引擎 —— public/js/roadpro.js（新建）：三张战区地图道路全细节（星港 6 条沥青路：湿沥青 / 路缘石 / 黄虚线 / 白边线 / 斑马线 / 箭头 / 路面文字 / 井盖 / 排水 / 修补 / 裂缝 / 轮胎印 / 油渍 / 积水 / 减速带 / 高杆灯 / 护栏 / 防撞柱 / 路牌 / 龙门架；航天基地 4 条混凝土路：伸缩缝 / 风沙 / 警示柱 / 探照灯 / 龙门架；雾隐岛 9 条湿石板路：鹅卵石贴图面 / 石路缘 / 木灯柱灯笼 / 木指路牌 / 石墩 / 木栅栏 / 木门楼）；public/js/engcore.js（新建）：EngineCore 统一物理 / 渲染引擎管理层（静态碰撞审计去重 _ecSkip、材质摩擦表、自适应求解迭代 / CCD、静态灯光预算、渲染统计、ecTex / ecMat 材质缓存）；physics.js 接入 _ecSkip 与材质表；bridge.js belt() 记录 map.roadBelts；mapmgr.js 接 RoadPro；main.js 接 EngineCore
 *  - v4.71：新地图可进入建筑 + F 键交互终端 —— public/js/zonebld.js（新建）：三张战区地图的实心建筑全部改为真正可进入（雾隐岛：岗亭 / 6 间民居（渔夫家 / 忘川酒馆 / 渔具铺 / 守夜人小屋 / 杂货铺 / 渔市仓）/ 潮汐修道院 / 沉没档案馆 空心化 + 室内陈设 + 灯光 + 战利品 + NPC + 交互点；星港：新建「港务货运站 · 冷链仓库」（含冷藏库隔间 / 温控台 / 办公桌 / 货检员 / 冷库管理员）+ 港务调度中心（三联调度大屏 / 港区沙盘 / 调度终端）+ 加油站便利店升级；航天基地：总装测试厂房（芯级 1:10 模型 / 检测终端）/ 指挥控制中心（主控大屏 / 指挥席 / 任务终端）/ 航天科普馆（返回舱 / 火箭模型 / 航天服展架 / 导览屏）/ 安检岗 升级）；新增 ZoneBldSystem（G.zonebld）：靠近交互点按 F 打开面板（终端简报 / 馆藏检索逐条换摘录 / 休息回血 / 咖啡提神 / 学识 +1），带冷却 / 现金 / 已有文档校验；全图 17 个可进入房间 / 38 处搜刮点 / 12 名功能 NPC / 8 个交互终端
 *  - v4.70：地形 2.0 + 联机地图管理 —— terrainpro.js：三张战区地图加装可走可掩体的真实地形（港口混凝土装卸高台 + 斜坡 / 防波堤乱石 / 积水洼；航天基地红岩台地 + 沙丘土脊 + 陨石坑 / 焦痕；雾隐岛双层草丘 + 沼泽水塘 + 架空木栈道 + 礁石群），新增 Rapier 圆柱静态碰撞（map.cylCols）；联机：Room.hostIp / hostOf / hostPlayer / isHost 房主体系（首个非观战进房者，同 IP 重连保持房主，真离开顺延）、Room.changeMap 房主切图（仅等待期 / 结算期，切到战区强制经典团战）广播 roommap + sys、welcome / roster 带 host 标记、getRooms / /api/info / lan-discovery 房间带 map 字段
 *  - v4.69：多地图系统 + 地图管理器（mapmgr.js，新建）—— 地图注册表 MAPS ×4：霓虹城 · 全域（默认完整世界）+ 星港 · 集装箱码头（战区圆 cx58 cz212 r108 · 夜港细雨 + 星空）/ 星河 · 航天基地（cx-22 cz-212 r126 · 暮色沙尘）/ 雾隐岛 · 忘川镇（cx1160 cz-300 r205 · 雾夜阴雨）；MapManager：主菜单地图选择条（#map-btns）+ 地图管理器面板（#map-mgr 卡片 / Canvas 2D 预览图 / 描述 / 特性 / meta）、localStorage(cs3d_map) + URL ?map= 深链；战区运行时 MapRuntime：圆形战区边界接入 map.constrainIsland 推回 + 贴边 HUD 提醒、出生点重定向（spawnAt 包装：单机 / 联机 / 死亡重生落点不在战区内时改用战区 T/CT 出生点）、战区指挥部（指挥帐篷 / 沙袋弧 / 军旗 / 照明灯柱 / 战区告示牌）、补给箱 push lootSpots、混凝土掩体（碰撞盒）、载具 push vehicleSpawns、训练假人改写 dummySpawns、战区工地 push lots、边界警戒桩 InstancedMesh + 四面「战区边界」牌；环境管线 engine.js envFogMul/envExpMul 乘入雾密度与曝光 + applyEnv（太阳方向 / 颜色 / 强度 / 天空 turbidity·rayleigh·mie / 半球光 / 雾色 / environmentIntensity）；天气粒子（雨 / 浮尘跟随镜头）+ 星空 Points；雷达橙色虚线战区环 + 位置条显示地图名与距边界；联机：join 携带 map、房间首人决定 room.map（Room.setMap），不一致 err code=map 拒绝入场，welcome / /api/lan 列表带 map；寻墓 / 阵地战 / 剧情 / 任务只在霓虹城 · 全域；单机存档保存 rec.map，读档地图不同自动切图刷新
 *  - v4.68：公共服务建筑群 1.0（civicpro.js，新建）—— ① 滨海实验学校（x 27..85, z 372..408）：可进入教学楼（6 间功能教室：初一(1)班/初一(2)班/初二(1)班/科学实验室/计算机教室/教师办公室兼广播室，隔墙 + 门洞 + 黑板 + 课桌椅 + 讲台 + 实验台 + 计算机 + 广播设备 + 走廊图书角/直饮水机/公告栏/荣誉柜）+ 校园（校门 + 门柱伸缩门 + 校名石 + 门卫室 + 砖柱铁艺围墙 + 升旗台国旗 + 篮球半场篮架 + 乒乓球台×2 + 绿化路灯宣传栏），讲台按 F 随堂测验（答对 +学识 +课堂笔记）、实验台做实验、计算机教室上机领题单、广播台播校园广播、升旗台升旗、篮球架投篮、直饮水机喝水、导览牌看平面图；② 星城市民图书馆（x -116..-84, z 117..139，门朝北）：借阅台 + 自助借还机 + 8 组书架 + 阅览长桌×2 + 馆藏检索终端 + 报刊架，按 F 借阅 10 本书目（读完打卡 +学识 +读书笔记）、OPAC 查馆藏下载电子资料、阅览桌静心阅读 +8HP、报刊架看头条；③ 城市公用电话亭 ×10：按 F 摘机进入拨号盘（LCD 屏/12 键/退格/挂断/号码簿），可拨 110 报警（自首消通缉）/120 急救（+25HP）/119/122/114 查号/12117 报时/62008888 实验学校总机/62001140 市图书馆/5566 星城快餐外卖（$15，10 秒后送到电话亭 +30HP）/12345 市民热线，市话 $0.5/次；共 26 个交互点、10 个交互种类、39 块牌面、+488 碰撞盒
 *  - v4.67：市政基础设施写实化 1.0（infrapro.js，新建）—— ① 星港跨海大桥：双索面实体钢管斜拉索（每塔每侧 2 排 × 12 根 = 96 根）+ 桥面索导管 / 塔端锚箱；混凝土索塔包覆（模板带 / 塔冠 / 避雷针 / 航空障碍灯 / 竖向轮廓灯 / 横梁检修栏杆）；桥面中央分隔带（混凝土护栏 + 防眩板 + 轮廓标）、两侧波形梁护栏（立柱 + 双波形梁 + 反光片）、伸缩缝、反光道钉、排水口、钢箱梁竖向加劲肋 / 桥底纵肋 / 两侧检修走道、塔基承台 + 防撞护舷、引桥挡土墙 / 引桥墩 / 桥台、入桥与出桥门架式绿底方向标志牌；② 滨海高架快速路：分段 T 梁（5 道纵梁）+ 盖梁端头、伸缩缝、桥侧集水管 + 墩柱落水管、四端出入口方向门架、盖梁桥铭牌；③ 9 座人行天桥：双面桥名铭牌 + 桥底限高牌；④ 6 座地铁 / 地下街入口：屋顶双面灯箱冠 + 顶棚检修爬梯；⑤ 雾隐岛桥头检查站：大跨钢桁雨棚 + 照灯阵 + 收费岛 ×2 + 栏杆机 + 车道绿灯 + 减速带 + 第二收费亭 + 停车检查门架牌
 *  - v4.66：行业楼群 2.0 + 城市布局 7.0 + 机场 2.0 —— ① T 组织产业 8 → 14 个行业（indbuilding.js / terror.js 新增 6 种专属产业楼：赤铁拆解场 scrap / 熔炉铸造厂 foundry / 金龙地下赌场 casino / 无影黑诊所 clinic / 黑讯中继站 relay / 青藤温室种植场 grow，各自专属屋顶造型 + 室内陈设 + 碰撞 + 掉落，全岛 14 处据点自动选址，机场用地不再落点）；② 城市布局 7.0（citylayout7.js，main.js 在布局 6.0 后调用）—— 复用净空校验在建成区缝隙里按尺寸降级选址：4 座社区篮球半场（15×9m 场地 + 场线 + 双篮架 + 三面围网 + 长椅灯柱）、6 处社区健身角（橡胶垫 + 漫步机 / 单杠 / 太极揉推轮 / 拉伸架）、7 座便民服务亭 + 快递柜（临街），全部登记碰撞盒与雷达矩形；③ 机场 2.0（expansion.js 临空经济区）—— 跑道边灯 / 中线灯 / 阈值绿红灯 / 滑行道蓝色引导灯 / PAPI 四灯 / 风向袋 / 4 根停机坪高杆灯（全部合并几何）、第二架静态客机（142,-326）、可进入「机场消防站 ARFF（184..232,-336..-314）」+ 2 辆消防车 + 消防员 NPC + 搜刮点、航站楼 T1 新增安检通道 ×2 / 门式安检机 / 免税货架 / 候机咖啡吧与更多搜刮点 NPC、航站楼前广场新增出租车候客区招牌 / 长椅 / 行道树 / 静态出租车
 *  - v4.65：阵地战 2.0「夺旗战场」—— 双方阵地中心各有阵地旗（home 旗杆 / taken 携带 / dropped 掉落 / exposed 旗杆暴露）：敌方阵地旗 3.4m 内按 F 读条夺旗（敌方指挥所存活 4.0s 护盾 / 被毁或落旗 1.5s）、携旗移速 ×0.88、携旗者阵亡掉旗 15s 无人拾取自归位（己方靠近 1.2s 归位）、携旗回到己方指挥所 8m 内自动交付 +1 分并奖励 $150、先夺 3 分（或打光对方命数）获胜；拆毁指挥所不再直接判负，改为移除该队旗杆护盾（exposed）；新增 ws 消息 flag（take/return）与广播 flag（take/drop/return/exposed/score/reset），welcome/round/trench 载荷带 flags/flagScore/flagNeed，tickTrenchFlags 每 tick 权威推进
 *  - v4.64：玩家搭建系统 3.0 —— 阵型预设（T 循环：单件 / 一字墙×3 / L 转角×3 / 弧形阵×5，多件预览幽灵 + 多件逐件校验 + 按件计材料 + 施工时长随件数增长）、滚轮 / 点击面板 / 快捷键选蓝图并 localStorage 记忆、自建掩体随单人存档保存与恢复（save.js snapshot/restore + build.exportBuilds/restoreBuilds）
 *  - v4.63：阵地工事 2.0 —— 掩体 / 工事 smart 吸附布局（0.5m 网格 + 邻近掩体端到端/并排自动对齐 + 贴地占地轮廓线）、F 拆除（掩体全额返还材料 / 己方阵地工事服务端返还 50% 资金）、受损分级外观（≤67% 倾斜压暗、≤34% 明显歪斜+裂纹+烟尘）、Esc 取消施工
 *  - v4.62：物理引擎 3.0 + 载具 3.0 + 城市布局 6.0 —— 物理：vehicles.js 活跃载具调度（只遍历活跃集合，0.25s 刷新休眠/唤醒、被撞当帧唤醒）、physics.js 步进耗时 EMA + 自适应负载（debris 140/casings 40 预算，高耗时自动减量/停抛弹壳）、CCD 子步上限 2、physics.stats() 诊断；载具：车灯 2.0（驾驶近光 + 两盏聚光前照灯 + 刹车/手刹尾灯高亮）、vehfx 悬挂二阶弹簧阻尼（过坎/碰撞冲击点头）；布局：新建 cityupgrade.js —— 内城人行道林荫树阵、45 路口街角口袋花园、内城 25 路口黄色网格禁停区（净空校验复用 cityscape.makeTester）。
 *  - v4.61：远古遗迹封印门 · 三把远古古钥 —— 新建 relicgate.js：B4 远古遗迹不再能从 B3 泵房东侧楼梯 / 升降机直接下去；三把远古古钥（青铜·B1 东地下街 / 符文·B2 中央站厅 / 黑曜·B3 泵房）立在发光石台上（按 F 拾取，雷达彩色菱形标记），泵房楼梯门洞被一扇带 3 个钥槽的符文封印石门堵死（碰撞盒 + Rapier 静态碰撞），集齐 3 把按 F 嵌入钥槽后石门下沉开启（移走碰撞 + 绿色光环）；升降机 lift_b3b4 同步被封印（未集齐不可下 B4，可上行）；story.js 第四章新增收集三钥 + 嵌钥开门目标，第五章起 / 寻墓模式自动解除；save.js 存读古钥与封印状态；hud 雷达画古钥/石门标记。
 *  - v4.60：NPC 车流驾驶 2.0 + 城市导览体验 —— skybridge.js buildTraffic 重写：26 辆 AI 车按道路限速（内城 31 / 环路 49 / 高速 75 km/h）；路口停止线红灯必停、黄灯能停则停；路口通行权互斥（同轴并行 / 异轴互斥 / 出口堵塞不进路口）；自适应跟车（约 2s 车距）；礼让行人（玩家 + NPC 路人 + 远程玩家 + 玩家驾驶载具，持续被挡 1.5s 鸣笛）；刹车灯 / 左右转向灯 / 车身俯仰侧倾；6s 卡死自动重新投放；signalInfoAt 信号读秒。城市体验：HUD 雷达下方位置路名条（路名 × 交叉口 · 区域）、驾驶提示条前方信号灯读秒、鸣笛音效与 HUD 提示。
 *  - v4.59：全城静态车动态化 —— 74 辆静态停放车（m.staticCars）全部改为动态载具：vehicles.js init() 改走 _spawnVehicle（动态刚体 + 四轮控制器 + 可破碎玻璃 + 耐久 + 乘员座位 + 联机 id park0…park73），删除 _spawnStatic / fixed 刚体路径；新增远距休眠（无人静止且距玩家 >55m 暂停控制器，<50m 或被撞动自动唤醒，sleepCount() 可读）、低速驻车轻刹、210m 车模距离可见性；hud.js 雷达停放车改小号淡黄点。
 *  - v4.58：渲染加速 3.0 + 全能参数台 + 联机分配与暂停面板 2.0 —— 新建 public/js/perf.js（PerfGovernor：帧时间 EMA 自动降/升档：内部渲染分辨率缩放 → 阴影刷新间隔 → 视距倍率 → 关 AO/SMAA/泛光/后期；手动覆盖 resScale/shadowEvery/distMul/lodMul/fpsLimit；引擎覆盖层 shadows/posts/fog/far）+ public/js/tunables.js（40+ 项实时参数：性能 / 画面 / 启动 / 操控 / 声音 / 界面 / 联机，全部存本机并即时生效）+ 服务器智能分配（按人数 → 战力 → 职业结构给「自动」玩家选边，开局自动平衡人数差 ≥2 的一方把人少的队补上，手动换队不再被自动平衡搬走）+ 暂停面板联机区（改名 / 换队（存活时预约，阵亡或下一局生效）/ 转职 / 房间成员列表 / 请求平衡）。
 *  - v4.57：全城房间陈设 2.0 + 市民外观 3.0 —— 新建 public/js/roomdress.js（buildRoomDress → m.roomdress：扫描塔楼 136 间 + 市政 11 间 + 医院 11 间共 158 间功能房，逐间探测四面实墙空段、避开门洞/已有碰撞盒/搜刮点/NPC 站位，按房型主题池摆入 727 件功能家具——饮水机/茶水柜/打印复印机/碎纸机/白板/书架/储物柜/保险柜/保管箱柜/药品推车/输液架/轮椅/氧气瓶/医疗废物桶/屏风/服务器机柜/UPS/工具车/托盘货架/哑铃架/瑜伽垫筐/零食柜/实验台/微波炉柜/行李架/落地灯/沙发/长凳/衣帽架/伞架/电风扇/冰箱/排队柱/纸箱堆/灭火器/绿植等 38 种程序化模型；每间房 +1 个可搜刮容器（m.lootSpots 前缀 rd_，156 个）、+ 地毯 86 块 + 挂钟 158 只；按材质合批 45 个 Mesh / 40.3 万三角面，碰撞盒 noRapier=true。public/js/remote.js 市民外观 3.0：新增 _citizenWardrobeHead（渔夫帽/空顶遮阳帽/贝雷帽/针织毛线帽/口罩/头戴式耳机/围巾）与 _citizenWardrobeBody（双肩背包/斜挎包/单肩托特包/前置腰包/折叠挂伞/腰侧双联工具包）按造型 key 哈希稳定分配，poseNpcArms 新增 takeaway（外带杯）/ umbrella（长柄伞）/ parcel（抱快递箱）三种手部姿态。map.js 在 cityscape 之后调用 buildRoomDress(this)。
 *  - v4.56：城市布局 5.0 + 载具外观 2.0 —— 新建 public/js/cityscape.js（路名体系：内城 5 横 5 纵 + 内环四路；45 个信号路口 43 块双向路名牌（绿底白字 + 英文 + 方向箭头）；内环 20 个出入口蓝底指路牌（3 行目的地 + 箭头 + 距离）；明珠大道 / 滨海大道中央隔离护栏 25 段 160m（立柱 + 双横梁 + 反光片，分段避让路口与车辆）；内城 25 路口 168 枚进口道地面导向箭头（左转 / 直行，按行驶方向旋转）；全部物件先净空校验 108 碰撞盒）；载具外观 2.0：skybridge.js AI 车流重做 3 种车身（三厢轿车 / SUV / 两厢小车）× 7 色（轮眉 / 门缝 / 把手 / 后视镜 / 牌照 / 轮毂 / 日行灯 / 贯穿尾灯）；vehicles.js 轮毂 / 卡钳按车种着色（RIM_STYLE 9 种）；fastworld.js 保护 AI 车流不参与静态合批（修复车模被烘进静态块的问题）
 *  - v4.55：天桥网络 + 城市交通系统 2.0 —— 新建 public/js/skybridge.js（9 座造型各异的人行天桥：钢桁架 / 帆塔斜拉 / 钢拱 / 玻璃廊桥 / 观景塔梯 / 风雨廊桥 / 无障碍坡道 / 钢箱梁下穿高架 / 悬索；每座 = 桥面 + 护栏 + 两端楼梯或坡道 + 桥名牌 + 搜刮点 + 站立 NPC + 桥面行人路线 + 小地图雷达条；45 个路口协同信号灯（内城 5×5 + 环路 20 个，28s 两相位 + 东西 2.7s/街 绿波带，540 颗灯泡 1 次实例化绘制）；14 辆 AI 地面车流（右侧车道、红灯停 / 黄灯判断 / 跟车保距 / 礼让玩家 / 路口随机转向）；main.js 主循环接线 m.traffic.update；map.js 在 buildMunicipal 之后调用 buildSkybridges）
 *  - v4.54：滨海市政大楼 —— 新建 public/js/municipal.js（市区西侧 80×44m「滨海市政大楼 / 市民服务中心」：市民办事大厅 + 东西贯通走廊 + 10 个封闭功能房间 = 市长办公室 / 市议会会议厅 / 行政审批科 / 财政税务科 / 城建规划科 / 档案室 / 机房 / 应急指挥中心 / 新闻发布厅 / 安保监控室；每间房都有专属家具 + 可交互物 + 文件保险容器 + NPC；室外北广场红毯 / 升旗台 / 花坛 / 雨棚 / 巨型金色楼名 + 市徽霓虹环 + 西侧停车场；350 件道具 / 42 容器 / 54 NPC / 4 辆静态车）
 *  - v4.53：滨海总医院 —— 新建 public/js/hospital.js（西南海岬 88×40m 两层外观三甲医院：门诊大厅 + 10 个封闭房间 + 东西走廊，每间房都有专属家具 / 可交互物 / 医疗容器 / NPC；室外急救车道 + 雨棚 + 红十字霓虹 + 救护车），city 医院区域掉落表 hosp + 全城 136 间塔楼房间 / 115 栋建筑内装体检
 *  - v4.52：活城 3.0 —— 新建 public/js/npcchat.js（NPC 社交系统：四类对话 pass 行人碰头 / visit 串门拜访摊主·乞丐·艺人 / banter 邻摊唠嗑 / phone 边走边接电话 + greet/hawk 跟玩家打招呼与摊主吆喝；头顶 3D 气泡 Sprite 池 12 个、话题库 300+ 句、昵称生成、说话比划/转头/转身姿态、串门寻路让位、旁听 HUD 字幕、stats 统计；npc.js 内圈行人翻倍到 110、对话中停步不被推挤）
 *  - v4.51：地下城 3.0 —— 新建 public/js/uglife.js（B1 商业街 / B2 地铁枢纽 / B3 研究所·下水道·泵房 / B4 远古遗迹 共 50 个可交互物件、28 种玩法：抓娃娃机 / 街机 / 扭蛋机 / 自拍亭 / 按摩椅 / 直饮水台 / 充电桩 / 许愿池 / 热食贩卖机 / 拳力机 / AED 急救站 / 紧急求助电话 / 研究所终端日志 / 样本柜血清 / 冷却阀 / 反应堆 SCRAM 控制台 / 备用发电机 / 洗消通道 / 闸门阀轮 / 排水暗格 / 泵房控制台 / 火盆 / 符文石碑 / 祭坛 / 晶簇 / 石碑铭文 / 宝箱 / 陶罐；B4 祭坛解谜：点亮 4 火盆 + 4 符文石碑后祭坛苏醒、地面八边形符文环点亮，拜祭获得 +40 生命 + 肾上腺素 30s + 再生 12s；氛围升级：B1 顶部管线 / 导视地灯带 / 墙裙霓虹 / 立柱灯环，B2 天花肋梁 / 立柱霓虹环 / 双向吊牌，B3 反应堆警戒地线 / 桥架 / 下水道与泵房顶部主管道，B4 四座矮灯台 / 四向符文地线；主循环接线：F 交互 / 提示 / 每 2 帧就近判定 + 动态发光件只更新玩家 30m 内
 *  - v4.50：行走与碰撞 3.0 —— 全城 278 个晚创建的静态碰撞盒（金属摊位/长椅/售货机/路障/箱桶）补进 Rapier（physics.addStaticBox/syncStaticColliders + map.addBox 自动注册），玩家与 NPC 共用同一份碰撞数据；贴墙滑行保速（斜顶墙 / 贴墙走把速度对齐滑行切向，不再每帧掉速）；镜头推出量时间平滑（向外立刻推出、回弹阻尼收回）；NPC 路径点预净化 _cleanPath + 行走 NPC 互避软分离 _sepNpc + 朝向/速度平滑（起步加速、拐弯走弧线）；CHAR_OFFSET 0.02→0.05 贴墙不抖；114 栋建筑门洞 114/114 可进可出、台阶自动上到 0.15m 地板
 *  - v4.49：碰撞与视线 2.0 —— NPC 不再当路障：玩家 ↔ 行走 NPC 改为软阻力（1.1m 内线性降到 0.42× 移速，可侧身挤过）；NPC 运动逻辑重写（玩家挡路自动侧绕 / 让行、遇阻 0.16s 探测左右绕行、累计卡死 1.8s 跳路点 / 4.2s 重定位，navStats 统计）；碰撞查询空间网格化（collideXZ/floorHeight/raycast 6m 网格，实测 collideXZ 68×、LOS 39× 提速）；镜头防穿墙（cameraPushOut 0.42m + 近裁剪 0.03，贴外墙不再钻进空调机/窗台/腰线网格看穿）；AI 隔墙不打人（story/quest/police/terror/copbuddy 全部加 raycast 遮挡校验）；修复 citylayout 两处碰撞盒参数错位（金属立柱 z 边界变 NaN 字符串）
 *  - v4.48：城市逻辑 2.0 · NPC 职业交互 —— 新建 public/js/npcinteract.js（NpcInteractSystem：29 种职业原型 / 70+ 专属交互：煎饼烤串奶茶水果摊点餐加料、摊贩闻花香翻旧书、乞丐施舍打听消息回赠旧铜板、街头艺人点歌打赏、擦鞋匠擦鞋、卖报人买报看动态头条、算命先生算卦赠幸运护符、画师画像、摄影师拍照、交通协管问路发水讲路况、快递员问路饮料、遛狗人撸狗问路、交警自首缴罚/查通缉/呼叫 CT 警力支援/治安情报、军人领口粮敬礼、保安调看监控扫武装目标、医生急救体检、药师咨询解毒剂止痛药、学者情报分析/风物讲解、机修师按耐久修车/查车况、厨师热汤套餐、店员/银行柜员/驿站志愿者分身份互动、邮局寄明信片包裹、健身教练体能训练拉伸、学生零食八卦、司机路况闲聊、工人问路歇脚、彩票站刮彩票、网吧歇脚、市民问候带路；问路/地铁到站/空投/产业/通缉/监控/头条/卦象全部读取真实城市状态；面板复用交易样式并保留货摊交易与招呼上车入口；街头职业 NPC 环境反应（协管对超速喊话、警察通缉喊话、摊主吆喝、乞丐讨钱）
 *  - v4.47：地铁站与地下建筑 2.0 —— 修复地铁入口阶梯被整岛地面挤出体 / 误摆电话亭遮挡（map.js land 挖洞 + inUgHole 拦截 + _clearHoleObstacles 清理）；地下楼层改为「楼梯 + 电梯」并行：新建 public/js/elevators.js（10 台玻璃井道电梯：6 座地面入口无障碍电梯、B1⇄B2 换乘电梯、B2⇄B3 实验电梯、B1 东地下街⇄B3 深井电梯、B3 泵房⇄B4 拆降机，呼梯/开门/进轿厢/关门/升降/到站/出梯状态机 + InstancedMesh 门扇 + Canvas 楼层显示器 + 合成叮咚/电机音）；underground.js 挖井道洞/楼板洞/天花板洞 + B1 连廊 + B3→B4 通廊；玻璃亭入口模型升级（门廊横梁 / 盲道警示带 / 踏步防滑条与踏步灯 / 立式线路图导览屏）；B2 中央换乘站与 4 座中途站候车厅升级（售票/售货吊牌 / 行李寄存柜 / 天花格栅灯阵 / 站台引导地灯）并全交互化：新建 public/js/stationlife.js 接管 76 处站内设备（售票机购票→闸机检票、售货机回血、垃圾桶、消火栓箱、候车长椅、问询处、发车信息屏、广告灯箱、站台大钟、线路图、寄存柜）；player.js 支持地下多层座椅高度。
 *  - v4.46：枪声引擎 & 枪械专属音色 —— audio.js 新增 GUN_PROFILES（42 把枪各一套独立音色：锐度瞬态 / 爆裂噪声 / 中频枪身 / 低频冲击 / 超低频 / 低频+空气双余响 / 金属泛音 / 机械回弹，消音器专用低闷「噗」声），_gun() 逐发随机 ±1.5% 音高 + 立体声抖动；weapons.js 42 把枪 sound 改为唯一 gs_<id>，远端开火（main.js）同步走专属音色；保留 GUN_ALIAS 兼容旧分类名并修复 smg_sd 缺失（原来落入 default）。
 *  - v4.45：首页 & 暂停面板 3.0 —— 首页精简为「快速开始 / 继续游戏 / 剧情战役」三卡：阵营/职业/玩法统一成分段胶囊单行、主 CTA 突出、新手说明折叠、移除冗长底部说明条；暂停面板改为玻璃质感卡片：大号「继续游戏」主按钮 + 三个图标功能磁贴（存档读档 / 设置 / 返回主菜单）+ 右上角存档状态徽标（单机已自动存档 / 联机不存档 / 观战），点卡片内部不再误触继续。
 *  - v4.44：贴花归属与残留清理 —— 裂纹 / 弹孔贴花记录归属（玻璃件 / 墙体路障掩体 / 木箱油桶道具），宿主被摧毁（玻璃整扇碎、墙体炸毁、道具打碎、塌楼清掉上层）时对应贴花一并移除，不再残留在窗框 / 空气里；联机远端复现同样清理。
 *  - v4.43：故事逻辑线延长为 9 章 + 两种新任务目标 —— 原终章改为第六章「黑箱核心」并续写「第七章 · 冷却危机（B3 泵房重启冷却泵，进入区域坚守 45 秒 + 三批增援 8 人）」「第八章 · 联合指挥大楼（东郊军区清守卫 + 破译 3 处终端 + 救老猫）」「终章 · 净化协议（东岸环球金融中心 1F：击退安保 + 破解 3 座中继服务器 + 陈曜 Boss 战 + 终止协议）」；story.js 新增 hold / hack 目标类型与 wave 分批增援；旧存档（通关旧终章 unlocked=6）自动补解锁第 7 章
 *  - v4.42：地铁连通 + 故事模式去传送 —— 1/4 号口候梯厅地下开门洞直通 B1→B2 楼梯（北/南楼梯栏板修正、B1 洞口双侧护栏、门楣指示牌「↓ B2 中央站」与引导灯带）；新增「东竖井」B1 东地下街 ⇄ B3 泵房 12m 双跑楼梯（短廊 + 梯段 A/B + 中间平台 + 上下指示牌，小吃档口移位让路）；故事模式全模式「不传送」：章节衔接 keepPos 保留位置/装备/金钱，阵亡原地（最后安全落点）重新部署，终章『回研究所』改为跑图路线
 *  - v4.41：载具物理 2.0 + 油门/氮气 —— 新增 public/js/vehphys.js（11 类载具功率受限牵引：power(kW) / 电子油门渐进 / 自动 5~6 挡变速箱 + 换挡扭矩中断 / 风阻 v² 使 WOT 极速收敛 vmax / 按住 Shift 氮气 N₂O 消耗回充 + 极速自然上浮 / 直升机 Shift 涡增加力）与 public/js/vehfx.js（加速抬头·刹车点头·过弯侧倾·换挡顿挫叠加在物理四元数上 / 氮气蓝焰·换挡回火 / 起步打滑·手刹甩尾轮胎白烟 / FOV 推背 + 镜头抖动）；新增肌肉车「蛮牛」车型（长引擎盖 + 双黑条纹 + 鸭尾 + 四出排气）；11 类载具极速重定标（跑车 155 / 肌肉车 142 / 警车 146 / SUV 124 / 皮卡 117 / 出租 126 / 面包 104 / 公交 81 / 卡车 86 / 直升机 108 / 快艇 112 km/h）+ 速度表新增油门开度条 / N₂O 氮气瓶条 / 氮气·换挡标签
 *  - v4.40：城市布局 4.0 + 载具速率 —— 新增 public/js/citylayout.js：利用城郊 clear≥13m 的空白地块再开发 12 处（4 社区公园 / 5 生态停车场 / 3 口袋广场），增量网格 120 个、碰撞 130、新增静态停放车 30 辆（静车 37→67）、树 30、长椅 22、路灯 32，雷达新增 park / parking / pocket 区块；新增 public/js/speedo.js：驾驶时底部下方速度表（km/h 大数字 + SVG 半圆弧速度条 + 红线区 + 挡位 N/R/D1~D6/B1~B6/✈ + 转速条 + 油门/刹车/手刹/滑行标签 + 极速刻度 + 倍率标签，20Hz 仅变化时写 DOM），SpeedoSystem.apply() 按原厂规格重算最高速度 / 加速（×mul、×mul^0.7）并自动修复新建载具；vehicles.js `_fly` 硬编码 24/-13 改为按 v.maxSpeed 缩放；设置页“操作与声音”新增载具速率滑块 0.60×~1.60×（localStorage cs3d_vehspeed，默认 1.00×）
 *  - v4.39：高楼 2.0 —— 现代塔楼逐层真实室内化（真墙 + 真窗洞 + 856 块可打碎玻璃（打裂 → 整扇碎两段碎，碎后可翻窗））· 楼内楼梯（直跑台阶 + 隐形斜坡）/ 多楼层电梯（F 键循环停靠 + 轿厢动画）/ 自动扶梯（1F→2F 传送带）· 15 种功能房间（客房/套房/办公/会议/机房/健身房/金库/柜员区/街机厅/影厅/VIP 影厅/仓库/酒廊/诊所/茶水间）· 136 间房 + 126 个带碰撞搜刮容器 + 54 名常驻 NPC · InteriorLights 逐层灯光 / spaceAt 室内外识别
 *  - v4.38：断肢影响动作 2.0 —— 断臂：无法开镜（右键拦截 + 强制退镜）、换弹 ×1.55（左）/ ×1.85（右）/ ×3.3（双臂）、后坐力 +35%/+55%、扩散 +30%/+45%、切枪读条 ×1.28/+1.40/+1.65、断右臂长枪射速 -15%、近战伤害 -28%（双臂 -55% 且不能重击），第一人称枪身单手歪斜晃动；断腿：禁跳/禁冲刺/禁二段跳、移速 42%、瘸腿镜头大幅摇晃（roll 0.085）、第三人称步频变慢+蹦跳加倍+左右歪身；双腿全断：强制匍匐爬行，站/蹲/C 键均无法起身（移速 0.70×0.38）；HUD 顶部新增 4 类断肢/重伤状态角标（脉动红框 + 效果说明）
 *  - v4.37：设置中心 + 主菜单精简 —— 新增全屏设置页（画面与性能 / 操作与声音 / 联机与网络 / 操作说明 / 关于）：集中 GPU·CPU 渲染模式与画质预设、实测帧率自动选档、鼠标灵敏度、视野 FOV（65~105）、音量、HUD 帧率角标、P2P / STUN / 观战、联机地址与操作说明，支持一键恢复默认；主菜单精简为「开始游戏 / 玩法模式 / 剧情战役」，联机大厅独立成页，暂停层可直接打开设置
 *  - v4.36：渲染加速 2.0 —— 角色 / 行人距离 LOD（远处固定角色跳过逐帧骨骼动作、状态粒子与物理同步）· 物理 / 警力 / HUD / 材质同步按 CPU 档降频 · 雷达静态底图离屏烘焙 + 框外警员不画 · CPU 档分辨率 0.5→0.4、点光 3→1、视距 / 小物件 / 角色替身半径全线收紧、关闭雨丝 / 浮尘 / 窗玻璃 · 雾更浓遮远景
 *  - v4.33：自研桌面终端 —— 新增 electron/main.js + preload.js（Electron 独立桌面窗口，自带渲染内核不依赖浏览器；内嵌启动本机节点 server.js + 局域网广播；端口默认 8090 可 --port 改；单实例；F11 全屏 / F12 调试 / 屏蔽 Ctrl+R；端口占用弹窗提示；关窗停服），start.bat / start.ps1 / start.sh / start.command 改为自研终端入口（缺失 Electron 时降级旧浏览器 App 窗口），首页右上角「自研桌面终端」徽标，预打包 Windows 客户端 CS3D.exe。
 *  - v4.32：街头百业 + 城市物品扩容 —— 新建 streetkit.js（顶点色合批建模工具 + 招牌贴图）/ streetfolk.js（17 种街头职业：
 *      煎饼 / 烤串 / 奶茶 / 水果 / 卖花 / 旧书 / 纪念品 7 类摊位 + 地摊乞丐 + 街头艺人 + 擦鞋匠 + 卖报人 + 算命先生 +
 *      人像画师 + 交通协管员 + 街头摄影师 + 外卖骑手 + 遛狗人；集市小街两排 5 摊 + 全岛散布，摊位热气 / 炭烟粒子、
 *      22 张可坐塑料凳、4 只小狗跟随）/ streetprops.js（InstancedMesh 批量摆放 628 件街头杂物：纸箱 / 塑料筐 / 木托盘 /
 *      垃圾袋 / 购物车 / 水马 / A 字招牌 / 叠放塑料凳 / 轮胎 / 旧报捆 / 外卖电动车 / 行李箱 / 蛇皮袋 / 塑料桶 / 纸屑）/
 *      21 种街头物品（煎饼果子 / 烤串 / 茶叶蛋 / 冰糖葫芦 / 珍珠奶茶 / 柠檬茶 / 矿泉水 / 苹果 / 烤红薯 / 水果拼盒 +
 *      花束 / 旧书 / 旧杂志 / 报纸 / 明信片 / 钥匙扣 / 拍立得照片 / 速写 / 平安符 / 铜钱 / 擦鞋套装）/
 *      trade.js 16 种街头货摊 + 打赏 / 施舍 / 点歌交互 + 回赠礼物；citylife.js 街道设施 409 → 542 件（新增 stool 可坐）
 *  - v4.31：燃烧 / 爆炸 / 打碎 逻辑 2.0 —— 新建 public/js/hazard.js（HazardSystem）：
 *    · 燃烧 FireSystem：1m 火格 + 每格燃料 + 每 0.32s 向 8 邻格蔓延（材质/风向下风 1.55× 逆风 0.55×）· 风向缓慢旋转
 *      木箱/高箱/油桶/载具/木围挡/可燃道具都是燃料 · 油桶受热 2.3s 殉爆 · 冰霜弹压灭火格 · 火尽留下焦痕
 *    · 爆炸 ExplosionSystem：BLAST_PRESETS 预设表（he/frag/rocket/gl/c4/barrel/vehicle）统一结算 · 遮挡只吃 25%~30%
 *      室内顶板下 半径 ×0.82 / 伤害 ×1.22 · 贴地爆炸 +5% · 破片刻束真实射线（可越过掩体/点爆油桶）· 连锁爆炸队列
 *      玩家自伤 + 状态（脑震荡/倒地/燃烧）· 震屏按距离衰减 · 二次火球/油火配色 · 联网广播 barrel/vehicle
 *    · 打碎：destruct.js 分阶段裂纹贴花（67% / 34% 血量两级 + 掉屑 + 音效）· 玻璃两段碎（首击裂纹 + 4 片玻璃碴，次击/重武器整扇碎）
 *      · 碎块数量按体积立方根缩放 + 开裂阶段加成 · 爆炸拆墙带遮挡判定 · 木箱/油桶/载具玻璃分阶段受击
 *    · 接入：player.js（手雷/弹射物/燃烧瓶/冰霜灭火/弹道命中点）· main.js（HazardSystem + 主循环 + net boom 路由 + 油桶殉爆）
 *      · c4.js / vehdmg.js（C4 与载具爆炸委托 hazard）· effects.js（crack 贴花 + 分类型爆炸）· physics.js（碎屑池/道具阶段/玻璃碎片）
 *  - v4.30：弹射物引擎 2.0 —— 新建 public/js/projectiles.js：
 *    · 枪弹弹道 castBullet()：按枪口初速叠加重力下坠（380~900 m/s · 100m 下坠 0.06~0.12m）· 最多穿透 3 层墙体（每层衰减并按材质/厚度改向）· 掠射跳弹（入射角 < ~66° 且硬质金属/混凝土/砖石/玻璃 ≥5cm 时镜面反射 + 曳光折线 + 跳弹声，最多 1 次、威力 ×0.52）；兼容旧返回字段
 *    · 飞行弹体 ProjectileEngine：RPG-7 火箭弹（初速 42 → 全程加速至 118 m/s · 150 m/s² 推进 · 微重力 1.5 · 尾焰+烟迹 · 命中一切即起爆 · 9.5m 半径 320 伤害 · 直击额外 40 · 物理冲击/碎屑/破坏/通缉）与 M79 40mm 榴弹（58 m/s · 重力 9.0 · 首次触地/触物跳弹 ×0.34 · 1.05s 引信/二次触地即炸 · 5.6m 半径 140 伤害 · 直击额外 45）；落水起爆
 *    · 武器与表现：weapons.js 新增 rpg7（T · $4200）/ m79（CT · $3400）+ 商店「重武器 · 弹射物」分类；gunmodels.js 新增两把第一/第三人称独立建模；player.js fireLauncher()/explodeProjectile() + 跳弹曳光/音效；audio.js 新增 rpg / gl / ricochet 音效；hud 商店说明；server.js BOOM_KINDS/PRICES/TEAM_ONLY/roleAllows；main.js 接入 G.projectiles 与 net boom(rocket/gl)
 *    · 投掷物物理参数表：physics.js createGrenade 按 kind 区分质量/弹性/摩擦/阻尼（破片弹 0.42kg 弹性 0.42 · 烟雾罐闷弹 · 燃烧瓶 0.58kg 几乎不弹落地即碎）；飞行中的手雷/投掷物加烟迹
 *  - v4.29：城市建模优化 · 屋顶不再贴窗户贴图 —— 根治「中环新城组团楼顶铺成立面窗户」：
 *    · public/js/roofs.js：新增导出 roofSurfaceMat(kind) / roofDeckGeo(w,d,kind)（14 种真实屋面：沥青 asphalt / 卷膜 membrane / 碎石 gravel / 金属 metal / 绿化 green / 瓦 tile / 石板 slate / 陶瓦 terracotta / 铜皮 copper / 木平台 deck / 棋盘格 checker / 技术屋面 tech / 防锈 rust / 铺装 paver）；buildQualityRoofs 与 _blockRoofs 的屋面盖板由「比楼顶小一圈（露窗边）」改为 deckGeo(w,d) 铺满整个楼顶，主城 114 栋 + 外围塔顶边角不再露出窗户贴图
 *    · public/js/cityplan.js：全部 4 种楼型改用 facadeBox() —— 立面按法线剔除 +Y 顶面三角、清空分组，另用 roofDeckGeo 铺真实屋面（每栋按楼型循环分配 ROOF_KINDS 屋面材质）；新增屋顶细部：女儿墙 parapet()（四面墙＋压顶＋霓虹轮廓线）、设备间 hvacBox()、屋顶水箱 roofTank()、通风管 ventStack()、天窗 skylight()、光伏板 solarRow()、屋顶花园 planter()（花池＋绿篱＋灌木球）、避雷针/天线 mastAnt()；A 双子板楼 / B 退台公寓（三级屋面＋露台花园）/ C 转角 L 形（两块屋面）/ D 裙楼＋塔楼（裙楼露台花园＋塔楼屋面＋环形檐口）重新建模；材质按组团合并网格（屋面按材质 kind 分别合并），stats.roofs 统计
 *    · 实测：cityplan roofs 46~48 块屋面；全城 114 栋屋顶全覆盖；组团中「朝上且带贴图的网格」= []；0 pageerror / 0 console error
 *  - v4.28：GPU 渲染 + 首页渲染控制条 —— 新建 public/js/gpu.js（probeGPU 双上下文探测：failIfMajorPerformanceCaveat 硬加速探针 + WEBGL_debug_renderer_info 显卡名，识别 SwiftShader / llvmpipe 等软件渲染，分级 soft / integrated / discrete，读 WebGPU · 最大纹理 · 各向异性 · 核数 · 内存，给出显卡简称、推荐画质与状态文案）
 *    · engine.js：QUALITY_PRESETS 增加 gpu 标志与 shadowEvery 阴影节流（GPU 中/高 每 2 帧刷新一次阴影，CPU 档关闭阴影、不再每帧重画级联阴影贴图）；修旧 bug（读 localStorage 的 cs3d_quality 而非 quality，用户选过的档不再被软件渲染检测覆盖）；WebGLRenderer 加 desynchronized:true、checkShaderErrors=false、shadowMap.autoUpdate=false；新增 renderInfo()
 *    · main.js：applyRender() 统一切档（engine / 剔除视距与分辨率 / cpufast 材质降级 / fastworld / body.cpu-mode / 渲染条同步 / 对局内通告）；首页顶部渲染条 #gpu-bar（GPU 渲染 / CPU 极速切换、4 档画质按钮、显卡状态灯与名称、推荐档位）；「实测帧率 · 自动选画质」逐档实测 1 秒选最优（≥45fps 里取最高 GPU 档，都不过取最高 FPS，GPU 档 <10fps 自动退 CPU）；主菜单背景改为隔帧渲染；F10 调试 HUD 增加渲染档 / 阴影节流 / 显卡行；index.html + style.css 新增渲染条与下拉框同步
 *    · 用户可在首页直接切换 GPU 渲染（低 / 中 / 高 / 极致）或 CPU 极速，选择写入 localStorage 并在下次启动保留
 *  - v4.27：T 产业瘫痪抢修时间改为 5 分钟（terror.js DOWN_RECOVER = 300s）—— 停产停支援直到抢修完成 · HUD / 面板 / 提示条显示剩余时间 m:ss · 恢复提示
 *  - v4.26：城市布局 3.0（cityplan.js）—— 中环新城 6 组团（口袋广场 + 4 种新式楼宇 21 栋，自动净空选址）· 明珠塔「三条腿」重做（三向斜撑外扩加粗 + 脚墩 / 环梁 / 霓虹环，任意视角三条腿都清晰可见）
 *  - v4.25：单机训练场 / 故事模式《黑箱档案》/ 潮汐之钥 存档系统（save.js）—— 自动存档 + 快速存档 F5/F8 + 3 个手动槽位 · 主菜单「继续游戏」· 完整状态恢复（位置 / 武器弹药 / 背包 / 徽章 / 状态 / 能力 / 剧情章节与目标 / 产业经济 / 通缉）· 读档自动备份当前进度并刷新世界 · 存档文本导出导入
 *  - v4.24：网络层 3.0「更稳 · 更人性化 · 更易用」—— rtc 信令：目标已离开房间立刻回 gone（发起方秒清理，不再干等超时）· 信令限频 150→400 条/秒（STUN 候选多也够用）· WebSocket 心跳 15 秒 → 5 秒一轮、连续 2 轮没回 pong 才判死（死连接最迟 10 秒清掉）· welcome / /api/info 能力宣告增加 p2pVer:2 / snapHz / hbMs

 *  - v4.8：屋顶系统 3.0 —— 14 套屋面贴图；16 部外挂钢结构楼梯 + 10 部观光电梯直达屋顶；42 根屋顶避雷针；5 座可操控双联 37mm 屋顶防空炮
 *  - v4.19：任务交互 2.0 —— quest.js 新增 6 类任务目标与对应 3D 交互道具（terminal 终端 / valve 阀门 / rune 符石 / beacon 祭坛灯 / pedestal 基座 / battery 电池 / lantern 提灯 / generator 发电机）：interact 按住 F / mash 连按 F（0.55s 回落）/ multi 多点任意顺序 / seq 多点按序（错序全灭重来，带 Ⅰ~Ⅴ 标签）/ carry 搬运（F 抱起 → 按住 F 放置）/ zone 区域坚守 T 秒（可触发增援）；第 12~18 章全部改为多类型目标组合；HUD 进度条 + 进度文字
 *  - v4.16：载具耐久 · 破碎 · 车窗可碎 · 车内乘员可击杀 + 水上载具 —— 新建 public/js/vehdmg.js（VehicleDamageSystem）：全部 11 种载具独立耐久（轿车 115 / SUV 195 / 皮卡 185 / 面包 170 / 出租 140 / 大巴 340 / 卡车 280 / 警车 170 / 直升机 210 / 快艇 120 / 游艇 210）；「完好 → 受损（冒灰烟）→ 起火（低于 34% 自动点燃 · 自燃烧车 2.4/s · 车内乘员被熏烧）→ 爆炸报废（焦黑残骸 + 掀飞 · 快艇沉没）」四态；每辆车玻璃拆成 6 块独立窗片（左前/右前/左后/右后/前挡/后窗，每块 52 HP）：子弹先打裂（裂纹贴图 + 星屑）再打碎（玻璃爆裂 + 飞溅），碎窗后子弹穿进座舱按射线击中座位上乘员（胸部 / 头部 ×2.35）→ 掉血、流血、可当场击毙并甩出布娃娃（击杀 +$300）；车身每发按武器类型扣耐久（狙击 / 步枪 / 霰弹 / 手枪 / 微冲 / 穿甲不同倍率），爆炸（手雷 / 破片 / C4）与燃烧瓶火区范围伤车并震碎玻璃、可连环殉爆，高速撞击（速度骤降）掉耐久 + 震窗；驾驶时新增底部「载具耐久 HUD」（车名 / 完好·受损·起火·报废 / HP 条 / 6 窗 ok·crack·brk 状态）。水上载具（vehicles.js）：新增快艇「浪尖」（27 m/s · 4 座）与游艇「海风」（17 m/s · 6 座），自动在岛屿外海 3 处下水点生成，W/S 油门倒车 · A/D 转向 · 空格刹停 + 浮力起伏 / 尾迹浪花，靠岸按 F 自动上岸；被毁后船身倾斜沉没。
 *  - v4.15：警察局 · 警员跟班派遣 —— 新建 public/js/copbuddy.js：山脊新城警察局（x -190..-138, z -66..-20）东门外新增「警察局派遣亭」（蓝白警务亭 + 发光招牌「警察局 · 警员派遣」+ 派遣终端 + 蓝色光柱 + 地面光环 + 地面 POLICE 110 字样）与「值班警长 周建国」（真实警员模型，玩家靠近转头看向你）；亭内 3.9m 按 F 打开面板（#copbuddy-panel，蓝白警务风 cb-*）：派遣 1 名 / 派遣 2 名巡警跟班（持枪警察模型 + 蓝色名牌 · 最多 2 名 · 免费）/ 召回全部跟班；只对守法者开放（通缉 ≥★1 拒绝派遣，已在身边的跟班停止跟随 2.2 秒后离开）；跟班 AI：跟随玩家（侧后方落位 · 掉队 42m 补位 · 碰撞绕行）、CT 阵营时自动向 34m 内 T 组织据点守卫开火（枪口焰 + 枪声 + 曳光弹 + 8~14 伤害），也会被 T 守卫当作目标射击（守卫优先打最近威胁）；阵亡 4.5s 殉职回收可再申请；右上角 HUD（#copbuddy-hud）：跟班 n/2 · 姓名 · 击毙 / 殉职 / 已派
 *  - v4.14：T 组织产业网络 + 支援系统 —— 新建 public/js/terror.js：全岛 8 处 T 产业据点（黑火兵工厂 / 灰烬制药实验室 / 夜潮走私码头 / 黑金地下钱庄 / 暗网情报网吧 / 黑市改装车行 / 铁血私兵营 / 幽灵伪造工坊），每处独立建模（镂空招牌+双语发光字 / T 旗帜 / 货箱油桶 / 地面光环 / 光柱信标 / 核心终端）+ 2 名「铁血守卫」；产业经济（产业资金 $ + 支援点 ⚡ 持续产出、被通缉 +25%、累计支援点升 4 级组织：街头帮派→地下辛迪加→武装集团→黑金帝国 产出 ×1.00/1.15/1.30/1.50）；K 面板呼叫支援：弹药补给 / 战地医疗 / 武装援军 ×3（跟随 + 自动对警开火）/ 军火空投箱（F 拾取 AK-47 + 防弹护甲）/ 火力覆盖（6 发迫击炮砸警）；击杀警察 +6⚡/$120、市民 +2⚡/$40 记功；T 玩家被通缉时据点守卫主动向靠近警察开火（不涨通缉）；CT 玩家可突袭核心（F 破坏 150 HP，打瘫停产 15 秒抢修）；右上角 HUD + 面板样式 tg-/th-
 *  - v4.13：NPC 交易 + NPC 上车 —— 新建 public/js/trade.js：街头 NPC 随身摊（按身份 roleCat 分 9 类货摊：军品弹药 / 急救医药 / 五金建材 / 数码情报 / 小吃饮品 / 学生文具 / 运动户外 / 杂货淘宝 …；每摊独立限量库存、现金钱包、交情等级（买 95→85 折、卖 +5→15%）、交情 4 级称号、约 40~60 秒自动补货、按 NPC 稳定种子生成货物）；F 与路人 / 车内乘客交易（靠近路人优先于上车，提示条同步显示），面板支持「买他的货 / 卖给他 / 请他上车 / 请他下车」；vehicles.js 新增 9 种车型座椅表 seatLayout / 乘员 API（addPassenger / removePassenger / freeSeats / doorPoint / localToWorld）与载客时车窗变透；npc.js 新增上车状态机（走向车门 → 入座 → 跟随车体位姿与朝向、头肩落在侧窗内、隐藏腿部防穿模、坐姿 / 高速抓扶手求生态、看窗外）与停车招呼（车速 <1.6 m/s 时 8.5m 内路人主动搭车）、离座回路线、死亡 / 玩家下车全员下车；主循环 / 提示 / 按键遮罩全部接入
 *  - v4.12：建模精修 2.0（PBR 表面细节 + 刹车卡钳 + 公交广告灯箱）—— 新建 public/js/surfmaps.js：程序化表面贴图库（拉丝金属 / 聚合物颗粒 / 木纹 / 橡胶 / 车漆金属闪粉 / 混凝土 / 岩石 / 灰泥，颜色贴图 + 由高度场求导生成的法线贴图，按种类缓存共享、零外部图片）；武器全部 mat() 材质自动套用（拉丝 / 颗粒 / 木纹 / 橡胶，envMapIntensity 1.15）；载具车漆加金属闪粉法线、镀铬/饰条拉丝、暗部聚合物，车轮新增红色刹车卡钳（固定于转向节、透过轮辐可见）；城市生活道具（消防栓 / 售货机 / 邮筒 / 长椅 / 咖啡桌椅 / 电话亭 / 垃圾桶 / 自行车 / 种植箱 / 公交站等）与周边地标 coastpro 全部材质补微观表面，公交候车亭背玻璃新增发光广告灯箱「夜航」
 *  - v4.11：周边地标 2.0 —— 新建 public/js/coastpro.js：五岬角地标重做（30m 红白灯塔 + 旋转光束 + 看守小屋；北岬望海台罗盘 + 飘旗 + 望远镜 + 导览牌；八角重檐观海亭；松林 33 棵松 + 18 级木梯瞭望塔 + 营地；东南礁岬海蚀柱群 + 海蚀拱门 + 沉船 + 栈桥小艇）、4 座近岸离岛各具特色（灯塔废墟 / 教堂 / 拱门 / 玛尼堆）、8 座远海岛屿（灯塔 / 火山 / 山脊 / 工业冷却塔 / 远城天际线 / 风电场 / 航标 / 拱门）、海上钻井平台 + 货轮 + 6 个航标浮标；coastColliders() 在 map 构造期注册与外观一致的碰撞盒
 *  - v4.10：人物建模 6.0 —— 解剖级手部（Lathe 椭圆薄掌 + 大鱼际/小鱼际 + 四指三节关节胶囊 + 两节拇指 + 指甲 + 半指战术手套护垫）、持枪手真正握持（右手握把 / 左手托护木）+ 两段式 IK 持枪手臂（上臂/前臂/袖口/腕表/护肘随手腕目标重解）
 *  - v4.9：赛博朋克城市层 —— 114 栋楼 1576 条霓虹灯带（转角立柱 / 腰线 / 女儿墙）；105 座错落楼冠（尖塔 / 全息广告牌框 / 霓虹光环 / 信号塔 / 机械阁楼）；121 面竖向霓虹汉字招牌；10 块动态 LED 巨幕；6 条天轨 12 辆飞行车；700 条霓虹雨 + 44 处湿路面倒影；自绘黄昏紫红星空穹顶；25 个路口双语路牌 + 4 面动态指路牌 + 6 条功能建筑全息光柱
 *  - v3.5：徽章系统（技能即徽章）—— 21 枚徽章（6 主动 + 15 被动），v4.7 起 2 槽装卸、主动徽章只用 G/T 两键驱动；6 个重要武器箱每局各 1 枚；服务端白名单 charms / skillHit / 铁壁减伤 / 血玉回血 / 贪婪赏金
 *  - v3.9：全场景粒子 · 人物疼痛 · 断肢系统 —— 血雾/血滴/血泊贴花/枪口硝烟/爆炸余烬尘浪烟柱/火焰余烬/脚步扬尘/空气浮尘；受击后仰硬直+闷哼+弹孔血迹+屏幕血溅+濒死心跳；左右臂/左右腿细分命中、肢体耐久（服务器手臂 65 / 腿 90 权威结算）、断肢（隐藏肢体+血肉白骨断面+断肢 Rapier3D 刚体飞出+持续滴血+布娃娃缺肢+重生恢复），联机广播 {t:'limb',id,part,by}
 *  - v3.8：真实窗户与物理破碎 —— 全部 114 栋可进入建筑 2848 扇可破坏玻璃窗（子弹/近战/爆炸一枪整扇碎、碎后可翻窗穿过、联机 destr 同步）；楼梯隐形斜坡（公寓外挂梯 + 6 座地铁/地下街入口）；室内/地下/楼梯/高架声学总线（低通+混响+回声）与 7 种材质脚步；Rapier3D 分材质碎片（玻璃/木板条/金属片/混凝土块）与动态道具耐久（木箱/高箱/油桶）
 *  - v3.7：武器扩展 —— 32 → 42 把枪（+10 把：双持贝瑞塔/92式/短剑/MP5SD/截短霰弹/SPAS-12/HK416/AK-74M/M82/PKM）+ 程序化枪模精修（导轨/散热孔/弹匣肋条/夜光机瞄/消音器/全息瞄具/两脚架/战术灯）+ 4 种新手雷（破片/震撼/燃烧弹/诱饵）+ C4 炸弹（T 购买 · 埋设 35s 引爆 · CT 按住 F 拆弹 5s · 服务器权威裁定回合胜负）
 *  - v3.6：天际线 3.0 —— 星耀广场·环球购物中心（自动选址 + 中庭/专柜/超市/屋顶花园）、114 栋楼屋顶精修（地坪/女儿墙霓虹压顶/空调风机/水箱/太阳能/广告牌/直升机坪等 493 件）、24 座天桥（10 座带室外楼梯可通行 + 14 座高空连廊）
 *  - v3.4：人物建模 3.0 —— 写实头雕（眼睑/虹膜高光/鼻梁鼻翼/双唇/喉结）+ 11 种人物造型（T 5 套：短乱发红头带 / 棒球帽 / 冷帽 不戴头盔 + 红头巾面罩 + 格纹头巾；CT 4 套：头盔 / 巴拉法面罩 / 棒球帽 / 冷帽；警员 2 套；NPC 8 套发型），按名字哈希稳定分配；布娃娃头部同步
 *  - v3.3：联机平台 —— 每台电脑装同一个客户端：UDP 局域网节点发现（lan-discovery.js，/api/lan）+ 观战系统（spec 席位：不参战、不占队、自由视角 / 跟随视角）+ 快照 10Hz
 * 运行： node server.js   （默认端口 8090，可用环境变量 PORT 覆盖；Windows 直接双击 start.bat / macOS·Linux 用 start.sh，会自动识别系统并打开浏览器）
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { LanDiscovery, lanIPs, lanInfos, lanBroadcasts } = require('./lan-discovery');

const VERSION = '4.74';
const PORT = parseInt(process.env.PORT || '8090', 10);
const PUBLIC_DIR = path.join(__dirname, 'public');
const TICK_MS = 50;               // 20Hz 逻辑帧
const END_TIME = 5;               // v2.3：一局结束（一方团灭）后的结算展示时间（秒）
// v2.3：默认「阵亡 30 秒重生 · 每人 5 条命 · 共享容器局内搜空不恢复（新一局开始才重置）」；可用环境变量覆盖（自动化测试用）
const RESPAWN_TIME = +(process.env.CS3D_RESPAWN || 30);          // 阵亡 30 秒后在出生点重生（死亡期间可以按 B 购物）
const LIVES_PER_PLAYER = +(process.env.CS3D_LIVES || 5);         // 每人 5 条命；一方所有人的命都死光才算输
const BOX_LIMIT = 40;             // v2.3：房间内死亡掉落盒上限
// v3.2：取代 v2.4「同 IP 一局只能进一次」—— 改为按 IP 记席位：同一局里重进 / 刷新 / 断线重连 → 按原来的剩余命数、金钱、击杀、队伍、职业继续
//       （同 IP 新连接会顶掉旧连接；离线席位保留 SEAT_TTL；CS3D_IP_SEAT=0 可关掉席位记忆，每次重进都是全新 5 条命）
const IP_SEAT_RESUME = process.env.CS3D_IP_SEAT !== '0';
const SEAT_TTL = +(process.env.CS3D_SEAT_TTL || 180);           // 离线席位保留秒数（超时释放，避免队伍命数被永不回来的席位拖住）
const ROOM_HOLD_MS = SEAT_TTL * 1000;                            // v4.24：最后一名玩家掉线后房间不立刻销毁 —— 保留到席位超时（期间进度冻结），断线重连 / 刷新还能续接原局原命数
const SEAT_TTL_MS = SEAT_TTL * 1000;
const ROOM_MOVE_ENABLED = process.env.CS3D_ROOM_MOVE !== '0';    // v3.2：允许服务器改房间（/room、/move、HTTP /api/move）
const WIN_REWARD = 3250;
const LOSS_REWARD = 1400;
const START_MONEY = 300;   // v1.9：初始金币 800 → 300（经济更拮据，要靠击杀与回合奖励赚钱）
const MAX_HP = 100;
// ══════════ v3.7：C4 炸弹（服务器权威）—— 环境变量便于自动化测试 ══════════
const C4_FUSE = Math.max(3, +(process.env.CS3D_C4_FUSE || 35));      // 埋设后引爆倒计时（秒）
const C4_DEFUSE_T = Math.max(0.5, +(process.env.CS3D_DEFUSE_T || 5)); // 按住 F 拆弹耗时（秒）
const C4_RADIUS = 19;                                                 // 爆炸致死半径（米）
const C4_NEAR = 6;                                                    // 拆弹 / 埋设校验的最大距离（米）
const BOOM_KINDS = new Set(['he', 'frag', 'flash', 'stun', 'smoke', 'molotov', 'incendiary', 'decoy', 'gas', 'cryo', 'rocket', 'gl', 'barrel', 'vehicle']);   // v4.31：+ 油桶殉爆 / 载具爆炸

// ══════════ v4.0：状态系统（与此客户端 public/js/status.js 的 STATUS 定义一致）══════════
//   bleed 流血 2.0/s（pow 倍率，断肢 1.2~1.6×）· burn 燃烧 7/s · poison 中毒 3/s · frost 冻伤 1.2/s（全部忽略护甲，持续掉血）
//   flash 致盲由客户端本地视觉判定，不进服务器权威表
const ST_DEF = {
  bleed: { dps: 2.0, max: 24 }, burn: { dps: 7, max: 8 }, poison: { dps: 3, max: 12 }, frost: { dps: 1.2, max: 8 },
  stun: { max: 4.5 }, concuss: { max: 7 }, knockdown: { max: 3.2 }, choked: { max: 4 },
};
const ST_DOT = ['bleed', 'burn', 'poison', 'frost'];
const ST_SERVER = new Set(Object.keys(ST_DEF));
const ST_DOT_NAME = { bleed: '流血', burn: '燃烧', poison: '中毒', frost: '冻伤' };
function stList(p) { const out = []; const st = p.status || {}; for (const id in st) { const s = st[id]; if (s && s.t > 0.01) out.push([id, +s.t.toFixed(2), s.pow || 1]); } return out; }
function statusSend(room, p) { if (!p || p.spec) return; room.broadcast({ t: 'status', id: p.id, list: stList(p) }); }
function statusApply(room, p, id, dur, pow = 1) {
  if (!p || !p.alive || p.spec || !ST_SERVER.has(id) || !(dur > 0)) return false;
  if (!p.status) p.status = {};
  const prev = p.status[id];
  const isNew = !prev || prev.t <= 0.01;
  const t = Math.min(ST_DEF[id].max || 24, Math.max(isNew ? 0 : prev.t, dur));
  p.status[id] = { t, pow: Math.max((prev && prev.pow) || 1, pow), acc: (prev && prev.acc) || 0 };
  if (isNew) statusSend(room, p);
  return isNew;
}
function statusClear(room, p) {
  if (!p) return; const had = p.status && Object.keys(p.status).length; p.status = {}; if (had) statusSend(room, p);
}
// v4.0：服务器权威 DoT 扣血（忽略护甲）—— 死亡则按最近攻击者记击杀 / 赏金（无攻击者记环境伤害）
function statusDotDamage(room, p, kind, dmg) {
  if (!p || !p.alive || p.spec || dmg <= 0) return;
  p.hp = Math.max(0, p.hp - dmg);
  room.send(p, { t: 'dot', hp: p.hp, dmg, kind });
  if (p.hp > 0) return;
  const nm = ST_DOT_NAME[kind] || '持续伤害';
  const atk = p.lastAttacker && p.lastAttacker !== p.id && room.players.get(p.lastAttacker) && Date.now() - (p.lastHurtAt || 0) < 15000 ? room.players.get(p.lastAttacker) : null;
  let reward = 0;
  if (atk && atk.team !== p.team) {
    atk.kills += 1; atk.score += 2; p.score = Math.max(0, p.score - 1);
    reward = KILL_REWARD.default; if (hasCharm(atk, 'ch_greed')) reward = Math.round(reward * 1.15);
    atk.money = Math.min(16000, atk.money + reward); room.send(atk, { t: 'money', v: atk.money });
    if (hasCharm(atk, 'ch_vital') && atk.alive) { atk.hp = Math.min(MAX_HP, atk.hp + 25); room.send(atk, { t: 'vital', hp: atk.hp, armor: atk.armor, helmet: atk.helmet, alive: atk.alive }); }
  }
  room.broadcast({ t: 'kill', killer: atk ? atk.id : '', killerName: atk ? atk.name : nm, victim: p.id, victimName: p.name, weapon: nm, hs: false, reward });
  room.onPlayerDead(p);
}
// v4.0：每帧（20Hz）tick —— 状态计时、DoT 累计扣血、区域危害刷新、1 秒心跳同步
function tickStatuses(room, dt, now) {
  // 区域危害：火区 → 燃烧；毒气 → 中毒；烟雾 → 呛烟（队友除投放者外不受影响；同层才生效）
  if (room.hzones && room.hzones.length) {
    for (let i = room.hzones.length - 1; i >= 0; i--) {
      const z = room.hzones[i];
      z.life -= dt;
      if (z.life <= 0) { room.hzones.splice(i, 1); continue; }
      if (now < (z.nextTick || 0)) continue;
      z.nextTick = now + 250;
      for (const pl of room.players.values()) {
        if (!pl.alive || pl.spec) continue;
        if (pl.team === z.team && pl.id !== z.owner) continue;
        if (z.y !== undefined && Math.abs((pl.pos.y || 0) - z.y) > 3.2) continue;
        if (Math.hypot(pl.pos.x - z.x, pl.pos.z - z.z) > z.radius) continue;
        if (z.kind === 'smoke') statusApply(room, pl, 'choked', 0.95, 1);
        else statusApply(room, pl, z.kind, z.sidDur || 1.7, z.pow || 1);
        if (z.kind === 'burn') { pl.lastAttacker = z.owner; pl.lastHurtAt = now; }
        else if (z.kind === 'poison') { pl.lastAttacker = z.owner; pl.lastHurtAt = now; }
      }
    }
  }
  for (const p of room.players.values()) {
    if (!p.alive || p.spec) continue;
    const st = p.status; if (!st) continue;
    let changed = false;
    for (const id in st) {
      const s = st[id]; if (!s) continue;
      s.t -= dt;
      if (s.t <= 0) { delete st[id]; changed = true; continue; }
      if (ST_DOT.indexOf(id) >= 0) {
        const dps = (ST_DEF[id].dps || 0) * (id === 'bleed' ? (s.pow || 1) : 1);
        s.acc = (s.acc || 0) + dps * dt;
      }
    }
    if (changed) statusSend(room, p);
    // 每帧最多结算一种累计 ≥1 的 DoT（取累计最多的）
    let bestId = null, bestAmt = 0;
    for (const id of ST_DOT) { const s = st[id]; if (s && (s.acc || 0) >= 1) { const amt = Math.floor(s.acc); if (amt > bestAmt) { bestAmt = amt; bestId = id; } } }
    if (bestId) {
      st[bestId].acc -= bestAmt;
      statusDotDamage(room, p, bestId, bestAmt);
      if (!p.alive) continue;
    }
    if (Object.keys(st).length && now - (p.stSyncAt || 0) > 1000) { p.stSyncAt = now; statusSend(room, p); }
  }
}


// 服务端只校验「购买价格」，武器数据表在客户端 public/js/weapons.js
const PRICES = {
  kevlar: 650, helmet: 1000,
  // 投掷物（v3.7：8 种手雷 · v4.0 +毒气 / 冰霜）+ C4
  he: 300, frag: 350, flash: 200, stun: 250, smoke: 300, molotov: 400, incendiary: 400, decoy: 150, gas: 350, cryo: 350, c4: 800,
  // 手枪（v2.9 +2 · v3.7 +2）
  glock: 200, usp: 200, p250: 300, deagle: 700, tec9: 500, cz75: 500, fiveseven: 500, r8: 600, dualberettas: 400, p92: 350,
  // 冲锋枪（v2.9 +3 · v3.7 +2）
  mp9: 1250, mp5: 1500, mac10: 1050, p90: 2350, ump45: 1200, mp7: 1500, bizon: 1400, vector: 1700, mp5sd: 1750,
  // 霰弹枪（v2.9 +1 · v3.7 +2）
  nova: 1050, mag7: 1300, xm1014: 2000, aa12: 2600, sawedoff: 850, spas12: 1800,
  // 步枪（v2.9 +3 · v3.7 +2）
  galil: 1800, famas: 2050, ak47: 2700, m4a4: 3100, sg553: 3000, aug: 3300, m4a1s: 2900, hk416: 3000, ak74m: 2500,
  // 狙击（v2.9 +2 · v3.7 +1）· 机枪（v3.7 +1）
  ssg08: 1700, awp: 4750, g3sg1: 5000, scar20: 5000, m82: 6500, m249: 5200, negev: 1700, pkm: 4600,
  // v4.30：重武器 · 弹射物（RPG-7 火箭筒 / M79 榴弹发射器）
  rpg7: 4200, m79: 3400,
};
const KILL_REWARD = {
  knife: 1500, mp9: 600, mp5: 600, mac10: 600, p90: 300, ump45: 600, mp7: 600, bizon: 600, vector: 600, mp5sd: 600,
  nova: 900, mag7: 900, xm1014: 900, aa12: 900, sawedoff: 900, spas12: 900,
  awp: 100, m82: 100, ssg08: 300, g3sg1: 300, scar20: 300,
  he: 300, frag: 300, molotov: 300, incendiary: 300, stun: 300, decoy: 150, c4: 300, gas: 300, cryo: 300, default: 300,
};
// ══════════ v3.5：徽章系统（技能即徽章）—— 严格白名单（与客户端 public/js/charms.js 一致）══════════
//   佩戴上限 v4.7 起 2 枚（2 槽装卸 · 驱动键只留 G/T）；短 cd：ch_iron（铁壁：受伤 -12%）/ ch_vital（血玉：击杀回 25 血）/ ch_greed（贪婪：击杀赏金 +15%）
const CHARM_IDS = new Set([
  'ch_quake', 'ch_blitz', 'ch_mend', 'ch_ward', 'ch_rail', 'ch_fury',
  'ch_iron', 'ch_vital', 'ch_swift', 'ch_hunter', 'ch_eagle', 'ch_greed', 'ch_scav', 'ch_ammo', 'ch_focus',
  'ch_steady', 'ch_medic', 'ch_miser', 'ch_jugg', 'ch_rapid', 'ch_luck',   // v4.6：+6 枚被动徽章
]);
const CHARM_MAX = 2;   // v4.7：徽章改为 2 槽装卸制（槽1=G / 槽2=T）
function sanitizeCharms(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const id of list) {
    if (typeof id === 'string' && CHARM_IDS.has(id) && !out.includes(id)) out.push(id);
    if (out.length >= CHARM_MAX) break;
  }
  return out;
}
const hasCharm = (p, id) => !!(p && Array.isArray(p.charms) && p.charms.includes(id));
const CHARM_FX_KINDS = new Set(['charm_quake', 'charm_blitz', 'charm_ward', 'charm_rail', 'charm_fury']);
const SKILL_KILL_REWARD = 300;       // 徽章主动技能击杀的赏金基数（与默认武器击杀一致）

// v3.7：与 public/js/weapons.js 的 def.team 完全同步（含 v2.9 枪 + v3.7 新枪）
const TEAM_ONLY = {
  ak47: 'T', galil: 'T', mac10: 'T', tec9: 'T', glock: 'T', sg553: 'T', g3sg1: 'T', sawedoff: 'T', ak74m: 'T', pkm: 'T',
  m4a4: 'CT', famas: 'CT', mp9: 'CT', usp: 'CT', mag7: 'CT', aug: 'CT', m4a1s: 'CT', scar20: 'CT', hk416: 'CT',
  rpg7: 'T', m79: 'CT',   // v4.30：重武器阵营限定
  c4: 'T',
};

// v1.9：职业（兵种）—— 与客户端 public/js/roles.js 的 weapons 白名单保持一致
const ROLE_NAMES = { assault: '突击兵', sniper: '狙击手', medic: '医疗兵', breacher: '爆破兵', scout: '侦察兵' };
// v3.7：与 public/js/roles.js 的 ROLES[*].weapons 严格同步（新增 10 枪 + 4 手雷）
const ROLE_WEAPONS = {
  assault: ['ak47', 'm4a4', 'galil', 'famas', 'ak74m', 'hk416', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'p92', 'dualberettas', 'he', 'frag', 'flash', 'stun', 'smoke', 'molotov', 'incendiary', 'decoy', 'gas', 'cryo'],
  sniper: ['ssg08', 'awp', 'm82', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'p92', 'dualberettas', 'he', 'frag', 'flash', 'stun', 'smoke', 'decoy', 'gas', 'cryo'],
  medic: ['mp9', 'mac10', 'mp5', 'p90', 'vector', 'mp5sd', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'p92', 'dualberettas', 'flash', 'stun', 'smoke', 'incendiary', 'decoy', 'gas', 'cryo'],
  breacher: ['nova', 'mag7', 'xm1014', 'spas12', 'sawedoff', 'm249', 'negev', 'pkm', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'p92', 'dualberettas', 'he', 'frag', 'flash', 'stun', 'smoke', 'molotov', 'incendiary', 'decoy', 'gas', 'cryo'],
  scout: ['mp5', 'mp9', 'mac10', 'p90', 'vector', 'mp5sd', 'ssg08', 'glock', 'usp', 'p250', 'deagle', 'tec9', 'p92', 'dualberettas', 'flash', 'stun', 'smoke', 'decoy', 'gas', 'cryo'],
};
const DEFAULT_ROLE = 'assault';
function roleAllows(role, item) {
  if (item === 'kevlar' || item === 'helmet' || item === 'c4' || item === 'rpg7' || item === 'm79') return true;   // 护甲 / C4 / 重武器对所有职业开放（C4 与重武器另由 TEAM_ONLY 限定阵营）
  const list = ROLE_WEAPONS[role] || ROLE_WEAPONS[DEFAULT_ROLE];
  return list.indexOf(item) >= 0;
}

/* ═══════════════════════ v2.6：联机玩法模式（与 public/js/modes.js 保持一致）═══════════════════════ */
const MP_MODES = ['classic', 'tomb', 'trench'];
// —— 寻墓模式：B4 远古遗迹（y = -22）里的 7 件圣物 + 祭坛交付点 ——
const TOMB_NEED = 5;
const TOMB_DEPOSIT = { x: 90, y: -21.6, z: 17, r: 5.0 };
const TOMB_PICKUP_R = 3.2;
const TOMB_RELICS = [
  { id: 'mask',     name: '黄金面具',     x: 80.5,  y: -22.0, z: 7.5 },
  { id: 'scepter',  name: '法老权杖',     x: 99.5,  y: -22.0, z: 8.0 },
  { id: 'chalice',  name: '亡灵圣杯',     x: 80.0,  y: -22.0, z: 27.5 },
  { id: 'sunwheel', name: '太阳金轮',     x: 100.0, y: -22.0, z: 27.5 },
  { id: 'scarab',   name: '黑曜石圣甲虫', x: 110.0, y: -22.0, z: 17.0 },
  { id: 'crown',    name: '诅咒王冠',     x: 112.5, y: -22.0, z: 11.6 },
  { id: 'eye',      name: '深渊之眼',     x: 112.5, y: -22.0, z: 22.4 },
];
// —— 阵地战：两座阵地（T 南·港区西空地 / CT 东南·变电站西空地）+ 可被摧毁的阵地工事 / 建筑 ——
// v3.0：在商店 / 复活点之外新增 10 种工事（铁丝网 / HESCO / 钢铁路障 / 龙牙 / 碉堡 / 哨卡 / 哨塔 / 雷达站 / 弹药箱 / 急救站）
// 注意：以下数值必须与 public/js/modes.js 的 TRENCH 表保持一致
const TRENCH = {
  base: { T: { x: -27, z: 256 }, CT: { x: 191, z: 247 } },
  r: 27,
  spawnRing: 7.2,
  // 工事 / 建筑：HP · 造价 · 同时上限 · 施工耗时 · 与其它工事的最小间距（米）· 作用半径
  tbHp:      { hq: +(process.env.CS3D_HQ_HP || 4000), wire: 260, hesco: 640, barrier: 820, dragon: 1150, bunker: 1700, sentry: 900, tower: 950, radar: 780, ammo: 550, med: 650, shop: 1400, spawn: 900 },
  tbCost:    { wire: 100, hesco: 140, barrier: 160, dragon: 180, bunker: 380, sentry: 260, tower: 320, radar: 420, ammo: 280, med: 340, shop: 400, spawn: 500 },
  tbLimit:   { wire: 6, hesco: 6, barrier: 4, dragon: 4, bunker: 2, sentry: 2, tower: 2, radar: 1, ammo: 2, med: 1, shop: 2, spawn: 2 },
  tbBuildT:  { wire: 1.0, hesco: 1.4, barrier: 1.5, dragon: 1.7, bunker: 2.4, sentry: 1.9, tower: 2.2, radar: 2.0, ammo: 1.4, med: 1.6, shop: 1.8, spawn: 1.8 },
  tbGap:     { wire: 2.4, hesco: 2.6, barrier: 2.8, dragon: 3.0, bunker: 6.0, sentry: 5.0, tower: 4.6, radar: 5.0, ammo: 4.0, med: 4.6, shop: 5.5, spawn: 5.5 },
  tbUseR:    { ammo: 3.5, med: 4.5, radar: 60 },       // v3.0：补给箱 / 急救站 / 雷达站 作用半径
  startMoney: 1200, roundIncome: 300,   // v3.0：入局军费 $1200（够建 2~3 种工事），之后每开新一局 +$300 阵地经费
};
// v4.65：阵地战「夺旗」规则（夺旗战场 2.0）
const TRENCH_FLAG = {
  need: 3,               // 先向己方阵地交付 3 面敌方旗帜的一方获胜
  home: { T: { x: -18, z: 256 }, CT: { x: 182, z: 247 } },   // 双方旗杆位置：各自指挥所面向战场方向 9m（避开 8.4m 见方的指挥所建筑）
  pickupR: 3.4,          // 夺旗 / 归位交互半径（从旗杆或落旗点算起）
  takeT: 4.0,            // 旗杆护盾中（敌方指挥所存活）的夺旗读条秒数
  exposedT: 1.5,         // 指挥所被摧毁 / 旗面掉落在地时的读条秒数
  returnT: 1.2,          // 己方掉落旗归位读条
  dropMs: 15000,         // 掉落旗 15 秒无人拾取自动归位
  depositR: 8.0,         // 携旗进入己方指挥所 8m 内自动交付
  scoreMoney: 150,       // 每次夺旗交付奖励军费
};
const TB_KIND_CN = { hq: '指挥所', wire: '铁丝网拒马', hesco: 'HESCO 防爆墙', barrier: '钢铁路障', dragon: '龙牙反坦克锥', bunker: '混凝土碉堡', sentry: '前沿哨卡', tower: '瞭望哨塔', radar: '战场雷达站', ammo: '弹药补给箱', med: '野战急救站', shop: '野战商店', spawn: '前线复活点' };
const MAP_IDS = ['neon', 'harbor', 'space', 'foghold'];   // v4.69：地图注册表（与 public/js/mapmgr.js 保持一致）
const MAP_NAMES = { neon: '霓虹城 · 全域', harbor: '星港 · 集装箱码头', space: '星河 · 航天基地', foghold: '雾隐岛 · 忘川镇' };
function modeName(m) { return m === 'tomb' ? '寻墓模式' : m === 'trench' ? '阵地战' : '经典团战'; }

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};

/* ---------------------------------- 房间 ---------------------------------- */

const rooms = new Map();

function newId() { return crypto.randomBytes(6).toString('hex'); }

/* v4.58：智能分配用的单人战力（击杀权重最高 + 得分） */
function teamPower(q) { return 1 + (q.kills | 0) * 1.5 + (q.score | 0) * 0.5; }

class Room {
  constructor(id) {
    this.id = id;
    this.holdUntil = 0;         // v4.24：无人在线时的保留截止时间（ms），0 = 正常
    this.players = new Map();   // id -> player
    this.phase = 'waiting';     // waiting | live | end（v2.3 起不再有 freeze 冻结期）
    this.round = 0;
    this.score = { T: 0, CT: 0 };
    this.timer = 0;
    this.liveT = 0;             // 本轮已进行秒数（用于状态包）
    this.lastWin = null;        // 'T' | 'CT' | 'draw'
    this.lossStreak = { T: 0, CT: 0 };
    this.winnerName = '';
    this.createdAt = Date.now();
    this.orgTimer = 0;
    this.lastRoundSync = 0;
    this.lastSnapshot = 0;
    this.tick = 0;
    this.vehicles = new Map();   // v1.8 载具位置联机同步：id -> { id, x, y, z, q:[4], owner, ownerName, at }
    // v2.0：可破坏场景 / 搭建掩体（全房间共享的状态，新玩家 welcome 时下发）
    this.builds = new Map();     // id -> { id, bp, x, z, yaw, by }
    this.destroyed = new Set();  // 已被摧毁的墙板 / 路障 / 围挡 / 掩体 id，以及塌楼 'B0'
    // v2.3：共享搜刮容器（cid -> { items:[{id,n}], ep, t }）、死亡掉落盒（id -> {...}）、已刷开的门禁门、局内编号
    // 共享容器物资「全服统一 + 拿一件少一件 + 局内搜空不恢复」；只有新的一局开始（startRound）才清空重来（lootRound = this.round 进客户端掉落 seed）
    this.loot = new Map();
    this.boxes = new Map();
    this.doors = new Set();
    this.nextBox = 1;
    // v3.2：按 IP 的「席位记忆」—— ip -> { round, name, team, role, lives, money, kills, deaths, score, armor, helmet, alive, pId, at }
    //   同一局里重进 → 按原命数续接（取代 v2.4 的 ipSeats 一局一次拒绝）；startRound 时只保留此刻在场玩家的席位
    this.seats = new Map();
    // v2.6：玩法模式（房间模式由第一个进房的人选择；之后进同一个房间的人沿用）
    this.mode = null;            // classic | tomb | trench（null = 还没人进过这个房间）
    this.map = null;             // v4.69：房间地图 id（neon | harbor | space | foghold）—— 第一个进房的人决定，其他玩家必须一致
    this.hostIp = '';            // v4.70：房主 IP（首个进房的非观战玩家；同 IP 换成新连接重进仍保留房主，房主真离开则顺延给最早进房的人）
    this.mapChangedAt = 0;       // v4.70：最近一次房主切换房间地图的时间戳
    this.relics = new Map();     // 寻墓：id -> { id, name, x, y, z, state:'idle'|'carried'|'done', by, byName, team, home:{x,y,z} }
    this.tombScore = { T: 0, CT: 0 };
    this.tb = new Map();         // 阵地战：id -> { id, kind:'hq'|'shop'|'spawn', team, x, z, yaw, hp, max, alive, by, name }
    this.flags = {};             // v4.65：阵地战夺旗 —— team -> { team, state:'home'|'taken'|'dropped', by, byName, x, z, droppedAt, exposed }
    this.flagScore = { T: 0, CT: 0 };
    this.resetFlags();
    this.nextTb = 1;
    this.lastTbHitSync = 0;
    this.c4 = null;              // v3.7：C4 —— { x,y,z,team,by,byName,plantedAt,explodeAt,defusing:{by,byName,startedAt} }
    this.hzones = [];            // v4.0：区域危害 —— 火区 burn / 毒气 poison / 烟雾 choked（服务器权威，每 250ms 给区域内玩家刷新状态）
  }

  /* ───────────── v4.65：阵地战「夺旗」状态（服务器权威）───────────── */
  resetFlags() {
    this.flags = {};
    for (const team of ['T', 'CT']) {
      const b = TRENCH_FLAG.home[team];
      this.flags[team] = { team, state: 'home', by: '', byName: '', x: b.x, z: b.z, droppedAt: 0, exposed: false };
    }
    this.flagScore = { T: 0, CT: 0 };
  }
  flagList() {
    const now = Date.now();
    return ['T', 'CT'].map((t) => {
      const f = this.flags[t];
      return { team: t, state: f.state, by: f.by, byName: f.byName, x: +f.x.toFixed(2), z: +f.z.toFixed(2), exposed: !!f.exposed,
        dropLeft: f.state === 'dropped' ? Math.max(0, Math.ceil((f.droppedAt + TRENCH_FLAG.dropMs - now) / 1000)) : 0 };
    });
  }
  flagPayload() { return { flags: this.flagList(), flagScore: { ...this.flagScore }, flagNeed: TRENCH_FLAG.need }; }
  // v4.65：每 tick 推进夺旗 —— ① 掉落旗 15s 超时自动归位 ② 携旗者阵亡/离线兜底掉旗 ③ 携旗者位置跟踪 ④ 带回己方指挥所 8m 内自动交付得分 / 到 3 分判胜
  tickTrenchFlags(now) {
    if (!this.flags || !this.flags.T) this.resetFlags();
    for (const team of ['T', 'CT']) {
      const f = this.flags[team];
      const b = TRENCH_FLAG.home[team];
      const cn = team === 'T' ? 'T' : 'CT';
      if (f.state === 'dropped' && now - f.droppedAt > TRENCH_FLAG.dropMs) {
        f.state = 'home'; f.by = ''; f.byName = ''; f.x = b.x; f.z = b.z; f.droppedAt = 0;
        this.broadcast({ t: 'flag', act: 'return', team, x: f.x, z: f.z, timeout: true });
        this.broadcast({ t: 'sys', text: `🏳 ${cn} 队掉落的旗帜 15 秒无人拾取，已自动归位` });
        continue;
      }
      if (f.state !== 'taken') continue;
      const c = this.players.get(f.by);
      if (!c || !c.alive) {
        f.state = 'dropped'; f.droppedAt = now; f.by = ''; f.byName = '';
        if (c && c.pos) { f.x = +c.pos.x.toFixed(2); f.z = +c.pos.z.toFixed(2); }
        this.broadcast({ t: 'flag', act: 'drop', team, x: f.x, z: f.z, byName: c ? c.name : '', droppedAt: now, dropMs: TRENCH_FLAG.dropMs });
        continue;
      }
      f.x = +c.pos.x.toFixed(2); f.z = +c.pos.z.toFixed(2);
      if (c.team === team) continue;           // 己方旗（异常）不交付
      const own = TRENCH.base[c.team];
      if (own && Math.hypot(c.pos.x - own.x, c.pos.z - own.z) <= TRENCH_FLAG.depositR) {
        const ownCn = c.team === 'T' ? 'T' : 'CT';
        f.state = 'home'; f.by = ''; f.byName = ''; f.x = b.x; f.z = b.z; f.droppedAt = 0;
        this.flagScore[c.team] = (this.flagScore[c.team] || 0) + 1;
        const bonus = TRENCH_FLAG.scoreMoney;
        c.money = Math.min(16000, (c.money || 0) + bonus);
        this.send(c, { t: 'money', v: c.money });
        this.broadcast({ t: 'flag', act: 'score', team, by: c.id, byName: c.name, scorer: c.team, score: { ...this.flagScore }, need: TRENCH_FLAG.need, bonus, x: f.x, z: f.z });
        this.broadcast({ t: 'sys', text: `🏁 ${c.name} 把${cn} 队旗帜夺回己方阵地交付！（${ownCn} 队夺旗 ${this.flagScore[c.team]}/${TRENCH_FLAG.need} · +$${bonus}）` });
        console.log(`[room ${this.id}] 🏁 ${c.name} 夺旗得分 → ${c.team} ${this.flagScore[c.team]}/${TRENCH_FLAG.need}`);
        if (this.flagScore[c.team] >= TRENCH_FLAG.need && this.phase === 'live') { this.winnerName = c.name; this.endRound(c.team); }
      }
    }
  }

  /* ───────────── v3.7：C4 炸弹（权威状态）───────────── */
  c4Reset() { this.c4 = null; }
  c4Info(now) {
    const c = this.c4;
    if (!c) return null;
    const t = now || Date.now();
    return {
      state: 'planted', x: c.x, y: c.y, z: c.z, team: c.team, by: c.by, byName: c.byName,
      left: Math.max(0, c.explodeAt - t), total: C4_FUSE * 1000,
      defusing: c.defusing ? { by: c.defusing.by, byName: c.defusing.byName, t: Math.max(0, (t - c.defusing.startedAt) / 1000), total: C4_DEFUSE_T } : null,
    };
  }

  /* ───────────── v3.2：IP 席位记忆（命数续接）───────────── */
  saveSeat(p) {
    if (!p || p.spec || !p.ip || !IP_SEAT_RESUME) return;   // v3.3：观战者不占席位
    this.seats.set(p.ip, {
      round: this.round, name: p.name, team: p.team, role: p.role,
      lives: Math.max(0, p.lives | 0), money: p.money | 0, kills: p.kills | 0, deaths: p.deaths | 0, score: p.score | 0,
      armor: p.armor | 0, helmet: !!p.helmet, alive: !!p.alive, pId: p.id, at: Date.now(),
      charms: Array.isArray(p.charms) ? p.charms.slice(0, CHARM_MAX) : [],   // v3.5：重进续接佩戴的徽章
    });
  }

  /* ───────────── v2.6：模式初始化 / 重置 ───────────── */

  setMap(id) {   // v4.69：房间地图 —— 首个进房者决定，后来者必须一致；返回是否一致
    if (MAP_IDS.indexOf(id) < 0) id = 'neon';
    if (!this.map) { this.map = id; console.log(`[room ${this.id}] 地图：${MAP_NAMES[id] || id}（${id}）`); }
    return this.map === id;
  }

  /* ───────────── v4.70：房主（第一个非观战玩家；按 IP 保持，重进不掉房主位）───────────── */
  hostOf() { for (const p of this.players.values()) if (!p.spec) return p; return null; }
  hostPlayer() {
    if (this.hostIp) {
      for (const p of this.players.values()) if (!p.spec && p.ip === this.hostIp) return p;
    }
    const first = this.hostOf();
    if (first) this.hostIp = first.ip || '';
    return first;
  }
  isHost(p) { const h = this.hostPlayer(); return !!(h && p && h.id === p.id); }

  /** v4.70：房主切换房间地图（等待期 / 结算期可切；切到战区自动把寻墓 / 阵地战改回经典团战） */
  changeMap(p, id) {
    if (MAP_IDS.indexOf(id) < 0) return { ok: false, why: '未知地图' };
    if (!this.isHost(p)) return { ok: false, why: '只有房主可以切换房间地图' };
    if (this.phase === 'live') return { ok: false, why: '回合进行中不能切换地图（等本局结束进入等待期 / 结算期再切）' };
    if (this.map === id) return { ok: false, why: '房间已经是这张地图' };
    this.map = id; this.mapChangedAt = Date.now();
    let forced = false;
    if (id !== 'neon' && (this.mode === 'tomb' || this.mode === 'trench')) { this.mode = 'classic'; forced = true; }
    this.broadcast({ t: 'roommap', map: id, mapName: MAP_NAMES[id] || id, mode: this.mode, forcedMode: forced, by: p.name, byId: p.id, time: this.mapChangedAt });
    this.broadcast({ t: 'sys', text: `🗺 房主 ${p.name} 把房间地图切换为「${MAP_NAMES[id] || id}」${forced ? '（战区只支持经典团战，模式已切回经典团战）' : ''}—— 房间内所有玩家将自动切换到该地图并重新加入` });
    console.log(`[room ${this.id}] 🗺 房主 ${p.name} 切换房间地图 → ${id}（${MAP_NAMES[id] || id}）${forced ? ' · 模式强制 classic' : ''}`);
    roomsChanged();
    return { ok: true, map: id, forcedMode: forced };
  }

  setMode(mode) {
    if (MP_MODES.indexOf(mode) < 0) mode = 'classic';
    if (this.mode) { if (this.map && this.map !== 'neon' && (this.mode === 'tomb' || this.mode === 'trench')) this.mode = 'classic'; return; }   // v4.69：战区地图只跑经典团战
    this.mode = mode;
    if (this.map && this.map !== 'neon' && (mode === 'tomb' || mode === 'trench')) { this.mode = 'classic'; return; }
    if (mode === 'tomb') this.resetRelics();
    if (mode === 'trench') { this.buildTrenchBase(true); this.resetFlags(); }   // v4.65：阵地战同时初始化双方阵地旗
    console.log(`[room ${this.id}] 玩法模式：${modeName(mode)}`);
  }

  resetRelics() {
    this.relics = new Map();
    for (const r of TOMB_RELICS) {
      this.relics.set(r.id, { id: r.id, name: r.name, x: r.x, y: r.y, z: r.z, state: 'idle', by: '', byName: '', team: '', home: { x: r.x, y: r.y, z: r.z } });
    }
    this.tombScore = { T: 0, CT: 0 };
  }

  relicList() {
    const out = [];
    for (const r of this.relics.values()) out.push({ id: r.id, name: r.name, x: +r.x.toFixed(2), y: +r.y.toFixed(2), z: +r.z.toFixed(2), state: r.state, by: r.by, byName: r.byName, team: r.team });
    return out;
  }

  buildTrenchBase(reset) {
    if (reset) this.tb = new Map();
    for (const team of ['T', 'CT']) {
      const b = TRENCH.base[team];
      const id = 'hq_' + team;
      this.tb.set(id, { id, kind: 'hq', team, x: b.x, z: b.z, yaw: 0, hp: TRENCH.tbHp.hq, max: TRENCH.tbHp.hq, alive: true, by: 'system', name: '系统' });
    }
  }

  tbList() {
    const out = [];
    for (const s of this.tb.values()) out.push({ id: s.id, kind: s.kind, team: s.team, x: s.x, z: s.z, yaw: s.yaw, hp: Math.round(s.hp), max: s.max, alive: s.alive });
    return out;
  }

  // 阵地战：某个点是否在 team 的阵地内（含缓冲区）
  inTrenchZone(team, x, z, pad = 0) {
    const b = TRENCH.base[team]; if (!b) return false;
    return Math.hypot(x - b.x, z - b.z) <= TRENCH.r + pad;
  }

  // 阵地战：某点附近是否有 team 活着的「野战商店」
  nearAliveShop(team, x, z, r = 9) {
    for (const s of this.tb.values()) {
      if (!s.alive || s.kind !== 'shop' || s.team !== team) continue;
      if (Math.hypot(s.x - x, s.z - z) <= r) return s;
    }
    return null;
  }

  // 阵地战：重生点 —— 若己方有活着的前线复活点 → 选离阵亡位置最近的那座旁边；否则回己方阵地指挥所周围一圈
  trenchSpawn(team, fromPos) {
    let best = null, bd = 1e9;
    for (const s of this.tb.values()) {
      if (!s.alive || s.kind !== 'spawn' || s.team !== team) continue;
      const d = fromPos ? Math.hypot(s.x - (fromPos.x || 0), s.z - (fromPos.z || 0)) : 0;
      if (d < bd) { bd = d; best = s; }
    }
    if (best) {
      const a = Math.random() * Math.PI * 2, r = 1.6;
      const x = best.x + Math.cos(a) * r, z = best.z + Math.sin(a) * r;
      const yaw = Math.atan2(-(best.x - x), -(best.z - z));
      return { x: +x.toFixed(2), y: 0, z: +z.toFixed(2), yaw: +yaw.toFixed(3), beacon: true };
    }
    const b = TRENCH.base[team], ring = TRENCH.spawnRing;
    const a = Math.random() * Math.PI * 2, r = 2.0 + Math.random() * (ring - 2.0);
    const x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r;
    const yaw = Math.atan2(-(b.x - x), -(b.z - z));
    return { x: +x.toFixed(2), y: 0, z: +z.toFixed(2), yaw: +yaw.toFixed(3), beacon: false };
  }

  // v1.8：房间内所有已同步载具的状态（新玩家加入时随 welcome 下发）
  vehList() {
    const out = [];
    for (const v of this.vehicles.values()) {
      out.push({ id: v.id, x: v.x, y: v.y, z: v.z, q: v.q, owner: v.owner || '', ownerName: v.ownerName || '' });
    }
    return out;
  }

  // v1.8：玩家掉线 → 释放他占用的全部载具（停在最后上报的位置，回到可驾驶状态）
  releaseVehicles(pid) {
    for (const v of this.vehicles.values()) {
      if (v.owner === pid) {
        v.owner = ''; v.ownerName = ''; v.at = Date.now();
        this.broadcast({ t: 'veh', id: v.id, x: v.x, y: v.y, z: v.z, q: v.q, owner: '', end: 1, vx: 0, vy: 0, vz: 0 });
      }
    }
  }

  broadcast(msg, exceptId) {
    const s = JSON.stringify(msg);
    for (const p of this.players.values()) {
      if (p.id === exceptId) continue;
      if (p.ws.readyState === 1) p.ws.send(s);
    }
  }

  send(player, msg) {
    if (player.ws.readyState === 1) player.ws.send(JSON.stringify(msg));
  }

  // v3.3：观战者（team === 'SPEC'）不计入阵容 / 队伍 / 回合；humanCount = 真正参战的玩家数
  specCount() {
    let n = 0;
    for (const p of this.players.values()) if (p.spec) n++;
    return n;
  }
  humanCount() {
    let n = 0;
    for (const p of this.players.values()) if (!p.spec) n++;
    return n;
  }
  specNames() {
    const out = [];
    for (const p of this.players.values()) if (p.spec) out.push(p.name);
    return out;
  }

  roster() {
    const arr = [];
    for (const p of this.players.values()) {
      if (p.spec) continue;   // v3.3：观战者不进战绩表 / 不显示为场上玩家
      arr.push({
        id: p.id, name: p.name, team: p.team, kills: p.kills, deaths: p.deaths,
        host: this.isHost(p),                                                                        // v4.70：房主标记（暂停面板换图权限 / 成员列表显示）
        score: p.score, money: p.money, alive: p.alive, bot: !!p.bot, wanted: p.wanted || 0,
        role: p.role || DEFAULT_ROLE,
        p2p: !!p.p2p,                                                                               // v3.2：支持 P2P 直连（WebRTC）
        resumed: !!p.resumed,                                                                        // v3.2：本局续接席位进来的
        lives: p.lives === undefined ? LIVES_PER_PLAYER : p.lives,                                   // v2.3：剩余命数
        respawnIn: (!p.alive && p.respawnAt) ? Math.max(0, Math.ceil((p.respawnAt - Date.now()) / 1000)) : 0,
        auto: p.auto !== false,                                                                      // v4.58：自动分配（可被智能平衡搬队）
        pendingTeam: p.pendingTeam || '',                                                            // v4.58：预约换队（阵亡 / 下一局生效）
        charms: Array.isArray(p.charms) ? p.charms : [],                                              // v3.5：佩戴的徽章（v4.7：最多 2 枚）
      });
    }
    return arr;
  }

  spawnPoints(team) {
    // v2.6：阵地战 → 在己方阵地指挥所周围一圈出生（朝指挥所）；其余模式：T 南侧 T 家 / CT 北侧 CT 家（与客户端地图坐标一致）
    if (this.mode === 'trench') {
      const b = TRENCH.base[team], out = [];
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, r = TRENCH.spawnRing;
        const x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r;
        out.push([x, z, Math.atan2(-(b.x - x), -(b.z - z))]);
      }
      return out;
    }
    const T = [
      [-6.2, 28.7, 0], [-2.0, 28.7, 0], [2.2, 28.7, 0], [6.4, 28.7, 0],
      [-4.0, 24.8, 0], [4.0, 24.8, 0], [-9.0, 25.0, 0], [9.0, 25.0, 0],
    ];
    const CT = [
      [-7.5, -26.2, Math.PI], [0, -26.2, Math.PI], [7.5, -26.2, Math.PI],
      [-3.0, -22.5, Math.PI], [3.0, -22.5, Math.PI], [0, -22.5, Math.PI],
    ];
    return team === 'T' ? T : CT;
  }

  assignSpawns() {
    const idx = { T: 0, CT: 0 };
    for (const p of this.players.values()) {
      if (p.spec) continue;   // v3.3：观战者不分配出生点
      const pts = this.spawnPoints(p.team);
      const pt = pts[idx[p.team]++ % pts.length];
      p.spawn = { x: pt[0], y: 0, z: pt[1], yaw: pt[2] };
      p.pos = { x: pt[0], y: 0, z: pt[1] };
      p.yaw = pt[2];
      p.pitch = 0;
    }
  }

  // v2.3：开始一局（不再有「冻结期 / 回合倒计时」——进场即开打，死了 30 秒重生，每人 5 条命，团灭判负）
  startRound(first) {
    this.round += 1;
    this.phase = 'live';
    this.timer = 0;
    this.liveT = 0;
    this.lastWin = null;
    this.winnerName = '';
    this.c4Reset();   // v3.7：新的一局 → 清掉上一局 C4
    this.hzones = [];   // v4.0：清空上一局残留火区 / 毒气 / 烟雾
    // v4.58：新一局生效的预约换队 + 智能平衡（只动人少那队的「自动」玩家，手动选边的不动）
    let _pend = [];
    for (const p of this.players.values()) if (!p.spec && p.pendingTeam) { p.team = p.pendingTeam; p.pendingTeam = null; p.auto = false; _pend.push(p); this.saveSeat(p); }
    if (_pend.length) this.broadcast({ t: 'sys', text: `🔄 预约换队生效：${_pend.map(q => `${q.name}→${q.team === 'T' ? 'T' : 'CT'}`).join('、')}` });
    this.autoBalance();
    this.assignSpawns();
    for (const p of this.players.values()) {
      if (p.spec) continue;   // v3.3：观战者不参加回合
      p.alive = true;
      p.hp = MAX_HP;
      p.armor = 0; p.helmet = false;
      p.lives = LIVES_PER_PLAYER;
      p.respawnAt = 0;
      p.keep = false;
      p.limbDmg = {}; p.severed = {};   // v3.9：新一局重置断肢 / 肢体伤害
      p.status = {}; p.lastAttacker = 0; p.lastHurtAt = 0; p.stSyncAt = 0;   // v4.0：新一局清空状态
      p.wanted = 0; p.lastPoliceHitAt = 0;
      if (first) { p.money = START_MONEY; p.kills = 0; p.deaths = 0; p.score = 0; }
      if (this.mode === 'trench') {   // v2.6：阵地战 —— 首次入局发 $900 军费；之后每开新一局 +$250 阵地经费
        if (first) p.money = Math.max(p.money, TRENCH.startMoney); else p.money = Math.min(16000, p.money + TRENCH.roundIncome);
      }
      this.send(p, {
        t: 'spawn', x: p.spawn.x, y: p.spawn.y, z: p.spawn.z, yaw: p.spawn.yaw,
        reset: true, round: this.round, phase: 'live', armor: 0, helmet: false, lives: p.lives,
      });
      this.send(p, { t: 'money', v: p.money });
      this.send(p, { t: 'vital', hp: p.hp, armor: p.armor, helmet: p.helmet, alive: true });
    }
    this.broadcast({ t: 'box', act: 'clear' });                      // v2.3：新一局清空上一局留下的死亡掉落盒
    this.loot.clear();                                               // v2.3：新一局 → 共享容器物资全部恢复（局内搜空不恢复，只有一局完整结束才刷新）
    this.broadcast({ t: 'lootReset', round: this.round });           // 客户端清空本地容器缓存 + 用新局号重新生成（掉落 seed = 房间|容器|局号|ep）
    // v2.6：模式相关重置 —— 寻墓：7 件圣物归位、比分清零；阵地战：清掉上一局所有建筑，重建双方满血指挥所
    if (this.mode === 'tomb') { this.resetRelics(); this.broadcast({ t: 'relic', act: 'reset', list: this.relicList(), score: this.tombScore, need: TOMB_NEED }); }
    if (this.mode === 'trench') { this.buildTrenchBase(true); this.resetFlags(); this.broadcast({ t: 'tb', act: 'reset', list: this.tbList() }); this.broadcast({ t: 'flag', act: 'reset', ...this.flagPayload() }); }   // v4.65：新一局重置阵地旗
    // v3.2：新的一局 → 按此刻在场玩家重建 IP 席位（上一局的命数 / 金钱记忆作废，大家重新 5 条命）
    this.seats = new Map();
    for (const pl of this.players.values()) { if (pl.spec) continue; pl.resumed = false; this.saveSeat(pl); }
    this.broadcast({ t: 'round', phase: 'live', timer: 0, round: this.round, mode: this.mode, score: this.score, lastWin: null, winner: '', lives: { T: this.teamLives('T'), CT: this.teamLives('CT') }, resp: {}, c4: null,
      tomb: this.mode === 'tomb' ? { score: this.tombScore, need: TOMB_NEED } : undefined,
      trench: this.mode === 'trench' ? { hq: { T: this.hqHp('T'), CT: this.hqHp('CT') }, hqMax: TRENCH.tbHp.hq, flagScore: { ...this.flagScore }, flagNeed: TRENCH_FLAG.need } : undefined });
    this.broadcast({ t: 'roster', players: this.roster() });
    console.log(`[room ${this.id}] 第 ${this.round} 局开始（${this.humanCount()} 人 · 每人 ${LIVES_PER_PLAYER} 条命${this.specCount() ? ' · 观战 ' + this.specCount() + ' 人' : ''}）`);
  }

  endRound(winner) {
    if (this.phase !== 'live') return;
    this.phase = 'end';
    this.timer = END_TIME;
    this.lastWin = winner;
    if (winner === 'T' || winner === 'CT') {
      this.score[winner] += 1;
      const loser = winner === 'T' ? 'CT' : 'T';
      this.lossStreak[winner] = 0;
      this.lossStreak[loser] = Math.min(4, this.lossStreak[loser] + 1);
      for (const p of this.players.values()) {
        if (p.spec) continue;   // v3.3：观战者不发奖励
        const won = p.team === winner;
        const reward = won ? WIN_REWARD : LOSS_REWARD + 500 * (this.lossStreak[p.team] - 1);
        p.money = Math.min(16000, p.money + reward);
        this.send(p, { t: 'money', v: p.money });
        this.send(p, { t: 'roundReward', win: won, reward, streak: this.lossStreak[p.team] });
      }
    }
    this.c4Reset();   // v3.7：回合结束 → C4 状态清空（客户端凭 phase=end 收尾）
    this.broadcast({ t: 'round', phase: 'end', timer: END_TIME, round: this.round, mode: this.mode, score: this.score, lastWin: winner, winner: this.winnerName, lives: { T: this.teamLives('T'), CT: this.teamLives('CT') }, resp: {}, c4: null,
      tomb: this.mode === 'tomb' ? { score: this.tombScore, need: TOMB_NEED } : undefined,
      trench: this.mode === 'trench' ? { hq: { T: this.hqHp('T'), CT: this.hqHp('CT') }, hqMax: TRENCH.tbHp.hq, flagScore: { ...this.flagScore }, flagNeed: TRENCH_FLAG.need } : undefined });
    this.broadcast({ t: 'roster', players: this.roster() });
    console.log(`[room ${this.id}] 第 ${this.round} 局结束（${modeName(this.mode)}），胜者：${winner}  比分 T ${this.score.T} : ${this.score.CT} CT`);
  }

  // v2.6：阵地战 —— 某队指挥所当前耐久（已被毁则 0）
  hqHp(team) {
    const hq = this.tb.get('hq_' + team);
    return hq ? Math.max(0, Math.round(hq.hp)) : 0;
  }

  // v2.3：全队剩余命数之和（v3.2：断线但席位仍在保留期内的同 IP 玩家，命数继续算在队伍里）
  teamLives(team) {
    let n = 0; const online = new Set();
    for (const p of this.players.values()) {
      if (p.team === team) n += Math.max(0, p.lives | 0);
      if (p.ip) online.add(p.ip);
    }
    if (IP_SEAT_RESUME) {
      for (const [sip, st] of this.seats) {
        if (st.round === this.round && st.team === team && !online.has(sip)) n += Math.max(0, st.lives | 0);
      }
    }
    return n;
  }

  // v2.3：玩家阵亡（hit / police_hit 共用）—— 扣 1 条命、安排 30 秒后重生、通知本人 + 全房间
  onPlayerDead(target) {
    target.alive = false;
    if (target.status && Object.keys(target.status).length) { target.status = {}; this.broadcast({ t: 'status', id: target.id, list: [] }); } else target.status = {};   // v4.0：阵亡清空状态
    target.lastAttacker = 0;
    target.deaths += 1;
    target.lives = Math.max(0, (target.lives === undefined ? LIVES_PER_PLAYER : target.lives) - 1);
    target.respawnAt = target.lives > 0 ? Date.now() + RESPAWN_TIME * 1000 : 0;
    this.saveSeat(target);                                        // v3.2：命数变化立刻写入 IP 席位（重进按新命数继续）
    target.lastPoliceHitAt = 0;
    if (target.wanted) { target.wanted = 0; this.broadcast({ t: 'wanted', id: target.id, name: target.name, w: 0 }); }
    // v2.6：寻墓模式 —— 携带圣物的人阵亡 → 圣物掉在阵亡位置（回到 idle，谁都能捡）
    if (this.mode === 'tomb') {
      for (const r of this.relics.values()) {
        if (r.state === 'carried' && r.by === target.id) {
          r.state = 'idle'; r.by = ''; r.byName = ''; r.team = '';
          r.x = +target.pos.x.toFixed(2); r.y = +(target.pos.y || -22).toFixed(2); r.z = +target.pos.z.toFixed(2);
          this.broadcast({ t: 'relic', act: 'update', id: r.id, state: 'idle', x: r.x, y: r.y, z: r.z, by: '', byName: '', team: '', dropped: true });
        }
      }
    }
    // v4.65：阵地战 —— 携旗者阵亡 → 敌方旗帜掉落在阵亡位置（15 秒无人拾取自动归位）
    if (this.mode === 'trench' && this.flags) {
      for (const team of ['T', 'CT']) {
        const f = this.flags[team];
        if (f && f.state === 'taken' && f.by === target.id) {
          f.state = 'dropped'; f.by = ''; f.byName = ''; f.droppedAt = Date.now();
          f.x = +target.pos.x.toFixed(2); f.z = +target.pos.z.toFixed(2);
          this.broadcast({ t: 'flag', act: 'drop', team, x: f.x, z: f.z, byName: target.name, droppedAt: f.droppedAt, dropMs: TRENCH_FLAG.dropMs });
          this.broadcast({ t: 'sys', text: `🏳 ${target.name} 倒下，${team === 'T' ? 'T' : 'CT'} 队旗帜掉落在 (${Math.round(f.x)}, ${Math.round(f.z)}) —— 15 秒内无人拾取将自动归位` });
        }
      }
    }
    this.send(target, { t: 'vital', hp: 0, armor: target.armor, helmet: target.helmet, alive: false });
    this.send(target, { t: 'dead', respawnIn: target.lives > 0 ? RESPAWN_TIME : 0, lives: target.lives });
    this.broadcast({ t: 'roster', players: this.roster() });
  }

  // v2.3：到点重生 —— 回出生点，满血；保留死前/死亡期间买到的护甲与头盔（武器弹药在客户端补满）
  // v2.6：阵地战 → 优先在己方活着的前线复活点旁重生；没有复活点则在己方阵地指挥所周围一圈
  respawn(p) {
    if (p.alive) return;
    p.respawnAt = 0;
    p.alive = true;
    p.hp = MAX_HP;
    // v4.58：预约换队 —— 阵亡重生时生效（换到目标阵营并被分配到新队出生点）
    if (p.pendingTeam && (p.pendingTeam === 'T' || p.pendingTeam === 'CT')) {
      const nt = p.pendingTeam; p.pendingTeam = null; p.team = nt; p.auto = false;
      this.assignSpawns(); this.saveSeat(p);
      this.broadcast({ t: 'sys', text: `🔄 ${p.name} 换队生效 → ${nt === 'T' ? '恐怖分子 T' : '反恐精英 CT'}` });
      this.broadcast({ t: 'roster', players: this.roster() });
    }
    p.limbDmg = {}; p.severed = {};   // v3.9：重生恢复被打断的手脚（客户端 resetBody / spawnAt 同步清空）
    p.status = {}; p.lastAttacker = 0; p.lastHurtAt = 0; p.stSyncAt = 0;   // v4.0：重生清空状态
    if (p.spec) return;
    let sp = { x: p.spawn.x, y: p.spawn.y, z: p.spawn.z, yaw: p.spawn.yaw };
    if (this.mode === 'trench') sp = this.trenchSpawn(p.team, p.pos);
    p.pos = { x: sp.x, y: sp.y, z: sp.z };
    p.yaw = sp.yaw; p.pitch = 0;
    this.send(p, {
      t: 'spawn', x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw,
      reset: false, respawn: true, round: this.round, phase: this.phase,
      armor: p.armor, helmet: p.helmet, lives: p.lives,
    });
    this.send(p, { t: 'vital', hp: p.hp, armor: p.armor, helmet: p.helmet, alive: true });
    this.broadcast({ t: 'status', id: p.id, list: [] });   // v4.0：重生广播清空状态（其他人移除燃烧 / 中毒 / 倒地表现）
    this.saveSeat(p);
    this.broadcast({ t: 'roster', players: this.roster() });
    console.log(`[room ${this.id}] ${p.name} 重生（剩余 ${p.lives} 条命）${this.mode === 'trench' ? ' @阵地' : ''}`);
  }

  aliveCount(team) {
    let n = 0;
    for (const p of this.players.values()) if (p.team === team && p.alive) n++;
    return n;
  }
  teamCount(team) {
    let n = 0;
    for (const p of this.players.values()) if (p.team === team) n++;
    return n;
  }

  /* ══════════════ v4.58：联机智能分配方案 ══════════════
   *   入房「自动」→ 按 人数差 → 战力差（击杀 + 得分）→ 职业结构（缺的职业优先）三层打分选边；
   *   开局 / 主动请求平衡时：人多的一队（差 ≥2）里把「自动」玩家（战力最低者优先）调去人少的一队；
   *   手动选过阵营的玩家（auto=false）永远不会被自动平衡搬走。 */
  teamStats() {
    const st = { T: { n: 0, power: 0, roles: {} }, CT: { n: 0, power: 0, roles: {} }, spec: 0 };
    for (const p of this.players.values()) {
      if (p.spec) { st.spec++; continue; }
      const s = st[p.team]; if (!s) continue;
      s.n++; s.power += teamPower(p);
      s.roles[p.role || DEFAULT_ROLE] = (s.roles[p.role || DEFAULT_ROLE] || 0) + 1;
    }
    return st;
  }
  pickSmartTeam(pw, role) {
    const st = this.teamStats();
    const scoreOf = (team) => {
      const me = st[team], other = st[team === 'T' ? 'CT' : 'T'];
      const dn = Math.abs((me.n + 1) - other.n);            // 人数平衡最重要
      const dp = Math.abs((me.power + pw) - other.power);   // 战力其次
      const need = me.roles[role] ? 1 : 0;                  // 本队还没有这个职业 → 优先补位
      return dn * 100 + dp * 4 + need * 6 + me.n * 0.5;
    };
    const sT = scoreOf('T'), sCT = scoreOf('CT');
    if (Math.abs(sT - sCT) < 0.001) return Math.random() < 0.5 ? 'T' : 'CT';
    return sT < sCT ? 'T' : 'CT';
  }
  autoBalance(opts = {}) {
    const moved = [];
    for (let iter = 0; iter < 6; iter++) {
      const st = this.teamStats();
      const diff = st.T.n - st.CT.n;
      if (Math.abs(diff) < 2) break;
      const big = diff > 0 ? 'T' : 'CT', small = diff > 0 ? 'CT' : 'T';
      const cands = [...this.players.values()].filter(q => !q.spec && q.team === big && q.auto !== false && !q.pendingTeam);
      if (!cands.length) break;
      cands.sort((a, b) => teamPower(a) - teamPower(b));
      const q = cands[0];
      q.team = small; q.pendingTeam = null; q.auto = true;
      this.saveSeat(q);
      moved.push(q);
    }
    if (!moved.length) return moved;
    this.assignSpawns();
    if (this.phase === 'live') {
      for (const q of moved) {
        if (!q.alive) continue;
        // 回合进行中：被调队的玩家原地重新部署（4 秒后在新队出生点复活，不扣命）
        q.alive = false; q.hp = 0; q.respawnAt = Date.now() + 4000;
        this.send(q, { t: 'dead', respawnIn: 4, lives: q.lives, switched: q.team });
      }
    } else if (this.phase === 'waiting') {
      for (const q of moved) if (q.alive) {
        this.send(q, { t: 'spawn', x: q.spawn.x, y: q.spawn.y, z: q.spawn.z, yaw: q.spawn.yaw, reset: true, round: this.round, phase: this.phase, armor: q.armor, helmet: q.helmet, lives: q.lives });
      }
    }
    const names = moved.map(q => `${q.name}→${q.team === 'T' ? 'T' : 'CT'}`).join('、');
    this.broadcast({ t: 'sys', text: `⚖ 智能分配：${names} 调到人少的一方（保持两队人数 / 战力均衡）` });
    this.broadcast({ t: 'roster', players: this.roster() });
    this.broadcast({ t: 'balance', moved: moved.map(q => ({ id: q.id, name: q.name, team: q.team })) });
    console.log(`[room ${this.id}] ⚖ 智能平衡：${names}`);
    return moved;
  }

  // v3.7：C4 每 tick 处理 —— 拆弹完成 / 拆弹者离开或死亡则取消 / 到点引爆
  tickC4(now) {
    const c = this.c4; if (!c) return;
    if (c.defusing) {
      const d = this.players.get(c.defusing.by);
      const dist = d ? Math.hypot(d.pos.x - c.x, d.pos.z - c.z) : 999;
      if (!d || !d.alive || d.team === c.team || dist > C4_NEAR + 1.5) {
        this.c4.defusing = null;
        this.broadcast({ t: 'c4', act: 'defuseCancel' });
      } else if (now - c.defusing.startedAt >= C4_DEFUSE_T * 1000) {
        const byName = d.name;
        this.c4 = null;
        this.broadcast({ t: 'c4', act: 'defused', by: d.id, byName, team: d.team });
        this.broadcast({ t: 'sys', text: `✂ ${byName} 拆除了 C4 炸弹 —— 反恐精英 CT 赢下这一局` });
        this.endRound(d.team);
        return;
      }
    }
    if (now >= c.explodeAt) {
      const x = c.x, y = c.y, z = c.z, team = c.team, byName = c.byName;
      this.c4 = null;
      this.broadcast({ t: 'c4', act: 'boom', x, y, z, team, byName });
      let killed = 0;
      for (const p of this.players.values()) {
        if (p.spec || !p.alive) continue;
        const d = Math.hypot(p.pos.x - x, p.pos.y - y, p.pos.z - z);
        if (d <= C4_RADIUS) { this.onPlayerDead(p); killed++; }
      }
      this.broadcast({ t: 'sys', text: `💥 ${byName || '恐怖分子'} 安放的 C4 引爆！${killed ? `半径 ${C4_RADIUS}m 内 ${killed} 人被炸倒` : ''} —— 恐怖分子 T 获胜` });
      this.endRound(team === 'CT' ? 'CT' : 'T');
    }
  }

  tickRoom(dt) {
    if (this.players.size === 0) return;   // v4.24：房间保留期内（所有玩家都掉线 / 已离开）冻结回合推进，等有人回来续接再继续
    this.tick++;
    const now = Date.now();

    if (this.phase === 'waiting') {
      if (this.humanCount() >= 2 && this.teamCount('T') > 0 && this.teamCount('CT') > 0) {   // v3.3：观战者不算人数
        this.phase = 'live';
        this.round = 0;
        this.score = { T: 0, CT: 0 };
        this.lossStreak = { T: 0, CT: 0 };
        this.startRound(true);
      }
      return;
    }

    if (this.phase === 'live') {
      this.liveT += dt;
      tickStatuses(this, dt, now);   // v4.0：状态计时 / 持续伤害 DoT / 区域危害（火 / 毒 / 烟）
      // v3.2：离线席位超时释放（默认 180s 没回来 → 释放席位，不再计入队伍命数）
      if (IP_SEAT_RESUME && this.seats.size) {
        const onlineIps = new Set(); for (const p of this.players.values()) if (p.ip) onlineIps.add(p.ip);
        for (const [sip, st] of [...this.seats]) {
          if (st.round === this.round && !onlineIps.has(sip) && now - (st.at || 0) > SEAT_TTL_MS) {
            this.seats.delete(sip);
            console.log(`[room ${this.id}] 离线席位超时释放：${sip}（${SEAT_TTL}s 未回来）`);
          }
        }
      }
      // v2.3：到点重生（30 秒）
      for (const p of this.players.values()) {
        if (!p.alive && p.respawnAt && now >= p.respawnAt) {
          if (p.lives > 0) this.respawn(p); else p.respawnAt = 0;
        }
      }
      // v3.7：C4 —— 拆弹计时 / 引爆判定（先于团灭判定）
      if (this.c4 && this.phase === 'live') this.tickC4(now);
      if (this.mode === 'trench' && this.phase === 'live') this.tickTrenchFlags(now);   // v4.65：夺旗 —— 掉落归位 / 自动交付 / 到分判胜
      // v2.3：团灭判定 —— 一方所有人的命全部耗尽 → 对方赢下这一局
      if (this.phase === 'live' && this.players.size > 0) {
        const tTotal = this.teamCount('T'), ctTotal = this.teamCount('CT');
        if (tTotal > 0 && ctTotal > 0) {
          const tL = this.teamLives('T'), cL = this.teamLives('CT');
          if (tL <= 0 && cL <= 0) this.endRound('draw');
          else if (tL <= 0) this.endRound('CT');
          else if (cL <= 0) this.endRound('T');
        }
      }
    } else if (this.phase === 'end') {
      this.timer -= dt;
      if (this.timer <= 0) this.startRound(false);
    }

    // 4Hz 状态广播（v2.3：带上双方剩余总命数 + 每个阵亡玩家的重生倒计时）
    if (now - this.lastRoundSync > 250) {
      this.lastRoundSync = now;
      const resp = {};
      if (this.phase === 'live') for (const p of this.players.values()) if (!p.alive && p.respawnAt) resp[p.id] = Math.max(0, Math.ceil((p.respawnAt - now) / 1000));
      this.broadcast({
        t: 'round', phase: this.phase, timer: Math.max(0, Math.ceil(this.timer)), round: this.round, mode: this.mode,
        score: this.score, lastWin: this.lastWin, winner: this.winnerName, liveT: this.liveT,
        lives: { T: this.teamLives('T'), CT: this.teamLives('CT') }, resp, c4: this.c4Info(now),
        tomb: this.mode === 'tomb' ? { score: this.tombScore, need: TOMB_NEED } : undefined,
        trench: this.mode === 'trench' ? { hq: { T: this.hqHp('T'), CT: this.hqHp('CT') }, hqMax: TRENCH.tbHp.hq, flagScore: { ...this.flagScore }, flagNeed: TRENCH_FLAG.need, flags: this.flagList() } : undefined,   // v4.65：4Hz 同步夺旗状态
      });
    }

    // v3.3：10Hz 快照（原来 15Hz 即每 3 tick；现每 2 tick 发一次，位置更顺滑、观战画面也更跟手）
    if (this.tick % 2 === 0) {
      const arr = [];
      for (const p of this.players.values()) {
        if (p.spec) continue;   // 观战者不占快照带宽
        arr.push([p.id, +p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2),
          +p.yaw.toFixed(2), +p.pitch.toFixed(2), p.hp, p.armor, p.helmet ? 1 : 0,
          p.alive ? 1 : 0, p.flags || 0, p.weapon || 0, p.team === 'T' ? 1 : 0]);
      }
      const snap = { t: 'snap', ts: now, p: arr };
      this.broadcast(snap);
    }
  }
}

/* ---------------------------------- 消息处理 ---------------------------------- */

function sanitizeName(s) {
  s = String(s || '').replace(/[\r\n<>]/g, '').trim().slice(0, 14);
  return s || ('玩家' + Math.floor(Math.random() * 900 + 100));
}

// v2.3：物品清单清洗（死亡掉落盒 / 共享容器物资）—— 只接受 [a-z0-9_] 的合法物品 id，最多 12 种、总数量 ≤ 300
function sanitizeItems(list) {
  if (!Array.isArray(list)) return [];
  const out = []; let total = 0;
  for (const it of list) {
    if (!it || typeof it.id !== 'string') continue;
    const id = it.id.slice(0, 24);
    if (!/^[a-z0-9_]{2,24}$/.test(id)) continue;
    const n = Math.max(1, Math.min(99, Math.round(Number(it.n) || 0)));
    const ex = out.find(o => o.id === id);
    if (ex) { ex.n = Math.min(99, ex.n + n); continue; }
    if (out.length >= 12 || total + n > 300) break;
    out.push({ id, n }); total += n;
  }
  return out;
}
function num(v, a, b) { return Math.max(a, Math.min(b, Number(v) || 0)); }

function cleanRoomId(id) {
  return String(id || 'main').replace(/[^A-Za-z0-9_\-\u4e00-\u9fa5]/g, '').slice(0, 16) || 'main';
}
function getRoom(id) {
  id = cleanRoomId(id);
  if (!rooms.has(id)) rooms.set(id, new Room(id));
  return rooms.get(id);
}

// v3.3：统一的 welcome 报文（玩家 / 观战者共用）
function welcomeMsg(room, p, extra) {
  const mode = room.mode || 'classic';
  return Object.assign({
    t: 'welcome', id: p.id, room: room.id, team: p.team, name: p.name, role: p.role,
    map: room.map || 'neon',                                        // v4.69：房间地图
    host: room.isHost(p),                                           // v4.70：是否房主（房主可在等待期 / 结算期切换房间地图）
    hostName: (room.hostPlayer() || {}).name || '',                 // v4.70：房主昵称
    resumed: false, seat: null,
    net: { p2p: true, rtc: true, seatTtl: SEAT_TTL, p2pVer: 2, snapHz: 10, hbMs: HEARTBEAT_MS },   // v3.2 网络层能力宣告 · v4.24 加 P2P 协议版本 / 快照频率 / 心跳
    charms: Array.isArray(p.charms) ? p.charms : [],                // v3.5：本人佩戴的徽章（进房 / 续接时恢复）
    mode,                                                          // v2.6：房间玩法模式
    players: room.roster(),
    specs: room.specNames(),                                       // v3.3：观战名单
    round: { phase: room.phase, timer: Math.max(0, Math.ceil(room.timer)), round: room.round, mode, score: room.score, lastWin: room.lastWin, winner: room.winnerName, lives: { T: room.teamLives('T'), CT: room.teamLives('CT') }, resp: {}, c4: room.c4Info(),
      tomb: room.mode === 'tomb' ? { score: room.tombScore, need: TOMB_NEED } : undefined,
      trench: room.mode === 'trench' ? { hq: { T: room.hqHp('T'), CT: room.hqHp('CT') }, hqMax: TRENCH.tbHp.hq, flagScore: { ...room.flagScore }, flagNeed: TRENCH_FLAG.need } : undefined },
    prices: PRICES,
    vehicles: room.vehList(),      // v1.8：房间当前载具位置 / 占用者
    builds: [...room.builds.values()],          // v2.0：已搭建的掩体
    destroyed: [...room.destroyed],             // v2.0：已破坏的墙板 / 建筑
    loot: Object.fromEntries(room.loot),        // v2.3：共享容器当前物资（全服统一）
    lootRound: room.round,                      // v2.3：本局局号（进掉落 seed；新一局物资会换一批）
    boxes: [...room.boxes.values()],            // v2.3：地上的死亡掉落盒
    doors: [...room.doors],                     // v2.3：已被门禁卡刷开的门
    c4: room.c4Info(),                          // v3.7：房间当前 C4 状态（null = 无）
    tomb: room.mode === 'tomb' ? { relics: room.relicList(), score: room.tombScore, need: TOMB_NEED, deposit: TOMB_DEPOSIT } : undefined,   // v2.6：寻墓
    trench: room.mode === 'trench' ? { list: room.tbList(), hqMax: TRENCH.tbHp.hq, zoneR: TRENCH.r, shopR: 9, ...room.flagPayload() } : undefined,   // v4.65：含夺旗状态                // v2.6：阵地战
  }, extra || {});
}

// v3.3：本机节点（局域网发现 + 联机平台）—— 每台电脑装同一个客户端，启动后在局域网广播自己的房间
const NODE_ID = crypto.randomBytes(4).toString('hex');
const NODE_NAME = String(process.env.CS3D_NODE_NAME || os.hostname() || 'CS3D 电脑').slice(0, 28);
const lan = new LanDiscovery({
  nodeId: NODE_ID, name: NODE_NAME, httpPort: PORT, version: VERSION,
  getRooms: () => [...rooms.values()].map((r) => ({ id: r.id, players: r.humanCount(), specs: r.specCount(), phase: r.phase, round: r.round, mode: r.mode || 'classic', map: r.map || 'neon' })),
  onLog: (m) => console.log('[lan] ' + m),
});
function roomsChanged() { try { lan.announceSoon(); } catch (e) {} }

function clampPos(p) {
  // v2.3：坐标范围放宽到整座岛 + 直升机高度上限 140；v2.7：±468；v4.4：新岛岬角伸到 ~700m，放宽到 ±720
  p.pos.x = Math.max(-720, Math.min(720, +p.pos.x || 0));
  p.pos.y = Math.max(-40, Math.min(140, +p.pos.y || 0));     // v2.5：地下最深 B4 在 y=-22，下限放到 -40
  p.pos.z = Math.max(-720, Math.min(720, +p.pos.z || 0));
}

// v2.4：把 IPv4-mapped IPv6（::ffff:1.2.3.4）和 IPv6 回环（::1）归一成普通 IPv4，方便按 IP 判重
function normIp(addr) {
  let a = String(addr || '');
  if (a.startsWith('::ffff:')) a = a.slice(7);
  if (a === '::1') a = '127.0.0.1';
  return a;
}

function handleJoin(ws, msg) {
  const room = getRoom(msg.room);
  // v4.69：房间地图 —— 第一个进房的人决定；地图不一致直接拒绝入场（客户端 err → 返回主菜单并提示）
  {
    const want = MAP_IDS.indexOf(msg.map) >= 0 ? msg.map : 'neon';
    if (!room.setMap(want)) {
      const cur = room.map, curName = MAP_NAMES[cur] || cur, wantName = MAP_NAMES[want] || want;
      const pmsg = `🗺 房间「${room.id}」的地图是「${curName}」，你选择的是「${wantName}」——无法加入。请先在主菜单「地图」里切到「${curName}」（可在地图管理器里点选）再进房，或换个房间号 / 让房主换图。`;
      try { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'err', code: 'map', msg: pmsg, room: room.id, roomMap: cur, yourMap: want })); } catch (e) {}
      console.log(`[room ${room.id}] ✖ 拒绝 ${sanitizeName(msg.name || '?')}：地图不一致（房间 ${cur} / 玩家 ${want}）`);
      return;
    }
  }
  // v2.6：房间玩法模式 —— 第一个进房的人决定（classic / tomb / trench）；后来的人沿用房间已有模式
  room.setMode(msg.mode);
  const ip = ws.ip || normIp(ws._socket && ws._socket.remoteAddress);
  if (!msg.spec && !room.hostIp) room.hostIp = ip;   // v4.70：第一个非观战进房者 = 房主（按 IP 保持）

  // v3.3：观战席位 —— msg.spec 为真：不顶号、不占 IP 席位、不进阵容 / 战绩表 / 回合，只收全房间状态 + 聊天
  if (msg.spec) {
    const sp = {
      id: newId(), ws, name: sanitizeName(msg.name || '观战者'), team: 'SPEC', room, spec: true,
      role: DEFAULT_ROLE, hp: 0, armor: 0, helmet: false, alive: false, money: 0, kills: 0, deaths: 0, score: 0,
      keep: false, pos: { x: 0, y: 20, z: 0 }, yaw: 0, pitch: 0, flags: 0, weapon: 0,
      spawn: { x: 0, y: 0, z: 0, yaw: 0 }, lastSeen: Date.now(), lastHitAt: 0, lastShotAt: 0,
      wanted: 0, lastPoliceHitAt: 0, limbDmg: {}, severed: {}, status: {}, lastAttacker: 0, lastHurtAt: 0, stSyncAt: 0, lives: 0, respawnAt: 0, ip, resumed: false, p2p: false, rtcAt: null,
    };
    ws.playerId = sp.id; ws.roomId = room.id;
    room.players.set(sp.id, sp);
    room.send(sp, welcomeMsg(room, sp, { spec: true, net: { p2p: false, rtc: false, seatTtl: SEAT_TTL, spec: true } }));
    room.broadcast({ t: 'sys', text: `👁 ${sp.name} 进入观战（当前 ${room.specCount()} 人观战，${modeName(room.mode)} · 第 ${room.round} 局）` });
    console.log(`[room ${room.id}] 👁 观战者 ${sp.name} 进入（观战 ${room.specCount()} 人 · 场上 ${room.humanCount()} 人）ip ${ip}`);
    roomsChanged();
    return;
  }

  // v3.2：同 IP 席位记忆（取代 v2.4「一局只能进一次」的拒绝）
  //   ① 同 IP 旧连接还连着（同一台电脑的旧标签页 / 刷新还没来得及断）→ 顶号：保存旧席位、断开旧连接
  if (ip) {
    for (const old of [...room.players.values()]) {
      if (old.ip !== ip) continue;
      room.saveSeat(old);
      try { room.send(old, { t: 'err', code: 'replaced', msg: '同一 IP 的新连接接管了你的席位（顶号）· 本局剩余命数已转交给新连接' }); } catch (e) {}
      room.players.delete(old.id);
      room.releaseVehicles(old.id);
      try { old.ws.close(4001, 'replaced'); } catch (e) {}
      room.broadcast({ t: 'sys', text: `${old.name} 被同一 IP 的新连接顶替（席位与剩余命数已转交）` });
      console.log(`[room ${room.id}] 同 IP 顶号：${ip} 旧 ${old.name} → 新连接（席位命数 ${old.lives}）`);
    }
  }
  //   ② 同一局里这个 IP 已有席位 → 续接原命数 / 金钱 / 队伍 / 职业 / 统计，玩家 id 复用（别人看到还是同一个你）
  const seat = (IP_SEAT_RESUME && ip && !msg.fresh) ? room.seats.get(ip) : null;
  const resume = !!(seat && seat.round === room.round);
  let team = msg.team === 'T' || msg.team === 'CT' ? msg.team : null;
  if (resume && (seat.team === 'T' || seat.team === 'CT')) team = seat.team;
  const wantRole = (resume && ROLE_WEAPONS[seat.role]) ? seat.role : (ROLE_WEAPONS[msg.role] ? msg.role : DEFAULT_ROLE);
  const isAutoTeam = !team;                                     // v4.58：没选阵营 / 选了「自动」→ 走智能分配
  if (!team) team = room.pickSmartTeam((resume ? teamPower({ kills: seat.kills, score: seat.score }) : 1), wantRole);   // v4.58：人数 → 战力 → 职业结构智能选边
  const pid = (resume && seat.pId && !room.players.has(seat.pId)) ? seat.pId : newId();
  const p = {
    id: pid, ws, name: sanitizeName(msg.name), team, room,
    auto: resume ? false : isAutoTeam, pendingTeam: '',     // v4.58：自动分配标记（手动选边的不参与自动平衡）
    role: wantRole,
    hp: MAX_HP, armor: resume ? (seat.armor | 0) : 0, helmet: resume ? !!seat.helmet : false,
    alive: true, money: resume ? Math.max(0, seat.money | 0) : START_MONEY,
    kills: resume ? Math.max(0, seat.kills | 0) : 0, deaths: resume ? Math.max(0, seat.deaths | 0) : 0, score: resume ? (seat.score | 0) : 0,
    keep: false,
    pos: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, flags: 0, weapon: 0,
    spawn: { x: 0, y: 0, z: 0, yaw: 0 },
    lastSeen: Date.now(), lastHitAt: 0, lastShotAt: 0,
    wanted: 0, lastPoliceHitAt: 0, limbDmg: {}, severed: {}, status: {}, lastAttacker: 0, lastHurtAt: 0, stSyncAt: 0,
    lives: resume ? Math.max(0, seat.lives | 0) : LIVES_PER_PLAYER, respawnAt: 0,   // v3.2：续接原命数
    charms: resume ? sanitizeCharms(seat.charms) : [],                              // v3.5：佩戴的徽章（重进续接）
    ip, resumed: resume, p2p: false, rtcAt: null,
  };
  ws.playerId = p.id;
  ws.roomId = room.id;
  room.players.set(p.id, p);
  room.holdUntil = 0;   // v4.24：有人进来了，解除房间保留（继续原局 / 原回合）
  room.saveSeat(p);

  const alreadyRunning = room.phase !== 'waiting';
  room.send(p, welcomeMsg(room, p, { resumed: resume, seat: resume ? { lives: p.lives, money: p.money, kills: p.kills, deaths: p.deaths, round: seat.round } : null }));
  room.send(p, { t: 'money', v: p.money });
  room.broadcast({ t: 'roster', players: room.roster() });
  if (resume) {
    room.broadcast({ t: 'sys', text: `${p.name} 重新进入房间（续接第 ${room.round} 局 · 剩余 ${p.lives} 条命 · $${p.money}）` });
    console.log(`[room ${room.id}] ↻ ${p.name} 续接席位（ip ${ip} · 第 ${room.round} 局 · 剩余 ${p.lives} 条命 · $${p.money}）`);
  } else {
    room.broadcast({ t: 'sys', text: `${p.name} 加入了房间（${team === 'T' ? '恐怖分子' : '反恐精英'}${isAutoTeam ? ' · 智能分配' : ''} · ${ROLE_NAMES[p.role]} · ${modeName(room.mode)}）` });
  }

  // 已有对局进行中：直接给新玩家分配出生点
  if (alreadyRunning) {
    const pts = room.spawnPoints(team);
    const idx = room.teamCount(team) - 1;
    const pt = pts[idx % pts.length];
    p.pos = { x: pt[0], y: 0, z: pt[1] };
    p.yaw = pt[2];
    p.keep = false;
    if (resume && p.lives <= 0) {
      // v3.2：命数已用尽 → 以「已阵亡 · 本局无重生」状态回房（等新一局开始自动满命）
      p.alive = false; p.hp = 0; p.respawnAt = 0;
      room.send(p, { t: 'vital', hp: 0, armor: p.armor, helmet: p.helmet, alive: false });
      room.send(p, { t: 'dead', respawnIn: 0, lives: 0 });
    } else if (resume) {
      // v3.2：续接席位 —— 回到出生点满血但保留原命数 / 护甲 / 金钱（不额外扣命）
      p.alive = true; p.hp = MAX_HP; p.respawnAt = 0;
      room.send(p, { t: 'spawn', x: pt[0], y: 0, z: pt[1], yaw: pt[2], reset: true, resumed: true, round: room.round, phase: room.phase, armor: p.armor, helmet: p.helmet, lives: p.lives });
      room.send(p, { t: 'vital', hp: p.hp, armor: p.armor, helmet: p.helmet, alive: true });
    } else {
      p.alive = true; p.hp = MAX_HP; p.armor = 0; p.helmet = false;
      p.lives = LIVES_PER_PLAYER; p.respawnAt = 0;                    // v2.3：中途加入也是 5 条命
      room.send(p, { t: 'spawn', x: pt[0], y: 0, z: pt[1], yaw: pt[2], reset: true, round: room.round, phase: room.phase, armor: 0, helmet: false, lives: p.lives });
      room.send(p, { t: 'vital', hp: p.hp, armor: 0, helmet: false, alive: true });
    }
    room.broadcast({ t: 'roster', players: room.roster() });
  }
  if (!alreadyRunning) {
    if (!isAutoTeam) { room.autoBalance(); room.broadcast({ t: 'roster', players: room.roster() }); }   // v4.58：手动选边导致人数失衡时，把「自动」玩家补到人少的一方
    if (room.players.size < 2) room.send(p, { t: 'sys', text: '等待其他玩家加入…（至少需要 2 人，且 T / CT 双方都有玩家；聊天框输入 /t 或 /ct 可换阵营）' });
    else if (room.teamCount('T') === 0 || room.teamCount('CT') === 0) room.broadcast({ t: 'sys', text: '需要 T 和 CT 双方各至少 1 人才能开始回合（聊天框输入 /t 或 /ct 切换阵营）' });
  }
  console.log(`[room ${room.id}] + ${p.name} (${team}) 共 ${room.humanCount()} 人${room.specCount() ? '（观战 ' + room.specCount() + '）' : ''} · ip ${ip}${resume ? ' · 续接席位 剩余 ' + p.lives + ' 命' : ''}`);
  roomsChanged();
}

// v3.2：服务器改房间 —— 把玩家从当前房间移到另一个房间（保留名字 / 职业 / 阵营，按全新入场进新房间）
//   来源：聊天框 /room <新房间>（自己搬）、/move <玩家名> <新房间>（搬别人）、HTTP GET /api/move?from=&name=&to=
function movePlayer(room, p, targetId, byWho) {
  if (!ROOM_MOVE_ENABLED) { room.send(p, { t: 'sys', text: '服务器已关闭房间迁移（CS3D_ROOM_MOVE=0）' }); return false; }
  const to = cleanRoomId(targetId);
  if (!targetId || to === room.id) { room.send(p, { t: 'sys', text: `已经在房间「${room.id}」了（用法：/room 新房间号）` }); return false; }
  const ws = p.ws;
  const info = { name: p.name, team: p.team, role: p.role, mode: room.mode, spec: !!p.spec, map: room.map || 'neon' };
  room.saveSeat(p);
  room.players.delete(p.id);
  room.releaseVehicles(p.id);
  try { room.send(p, { t: 'roomchange', room: to, from: room.id, by: byWho || '服务器', name: info.name }); } catch (e) {}
  room.broadcast({ t: 'sys', text: `${p.spec ? '👁 ' : ''}${p.name} 被${byWho || '服务器'}移动到房间「${to}」` });
  room.broadcast({ t: 'roster', players: room.roster() });
  if (room.phase === 'live') room.tickRoom(0);
  if (room.players.size === 0) rooms.delete(room.id);
  ws.roomId = ''; ws.playerId = '';
  console.log(`[room ${room.id}] ➜ ${p.name} 被${byWho || '服务器'}移到房间「${to}」`);
  // 新房间按全新入场处理（fresh:true 不吃旧席位），保留原名字 / 阵营 / 职业 / 玩法模式
  handleJoin(ws, { room: to, name: info.name, team: info.team === 'SPEC' ? undefined : info.team, role: info.role, mode: info.mode, map: info.map, fresh: true, movedFrom: room.id, spec: info.spec });
  roomsChanged();
  return true;
}

function onMessage(ws, raw) {
  let msg;
  try { msg = JSON.parse(raw); } catch (e) { return; }
  if (!msg || typeof msg.t !== 'string') return;

  if (msg.t === 'join') { if (!ws.playerId) handleJoin(ws, msg); return; }

  const room = ws.roomId ? rooms.get(ws.roomId) : null;
  const p = room && ws.playerId ? room.players.get(ws.playerId) : null;
  if (!room || !p) return;
  p.lastSeen = Date.now();

  // v3.3：观战者只允许 聊天 / ping / 离开（state / hit / buy / build / boxDrop / lootState / p2p / rtc 等全部忽略）
  if (p.spec && msg.t !== 'chat' && msg.t !== 'ping' && msg.t !== 'leave' && msg.t !== 'rename') return;   // v4.58：观战者也能改名

  switch (msg.t) {
    case 'state': {
      if (typeof msg.x === 'number') { p.pos.x = msg.x; p.pos.y = msg.y; p.pos.z = msg.z; clampPos(p); }
      if (typeof msg.yaw === 'number') p.yaw = msg.yaw;
      if (typeof msg.pitch === 'number') p.pitch = Math.max(-1.6, Math.min(1.6, msg.pitch));
      p.flags = (msg.f | 0) & 0x7f;   // v4.35：bit5=换弹 bit6=瞄准
      if (typeof msg.w === 'number') p.weapon = msg.w & 0xff;
      break;
    }
    case 'hit': {
      const target = room.players.get(msg.target);
      if (!target || target.id === p.id) return;
      if (!p.alive || !target.alive) return;
      if (target.team === p.team) return;            // 无友伤
      if (room.phase !== 'live') return;
      const now = Date.now();
      if (now - p.lastHitAt < 25) return;        // 20ms 内只接受一次命中（霰弹枪在客户端合并为一次）
      p.lastHitAt = now;
      // 距离校验（防乱报）
      const dx = target.pos.x - p.pos.x, dz = target.pos.z - p.pos.z;
      if (dx * dx + dz * dz > 160 * 160) return;

      const raw = Math.max(1, Math.min(200, +msg.dmg || 0));
      // v3.9：命中部位细分 头 / 左臂 / 右臂 / 左腿 / 右腿 / 躯干（旧版 legs 兼容成 legL）
      const PART_OK = { head: 1, body: 1, armL: 1, armR: 1, legL: 1, legR: 1 };
      let part = PART_OK[msg.part] ? msg.part : msg.part === 'legs' ? 'legL' : 'body';
      const ap = Math.max(0.3, Math.min(1, +msg.ap || 0.5));
      let mult = part === 'head' ? 4 : /^arm/.test(part) ? 0.9 : /^leg/.test(part) ? 0.75 : 1;
      let dmg = raw * mult;
      let armorLoss = 0;
      const armored = target.armor > 0 && !(part === 'head' && !target.helmet);
      if (armored) {
        const afterArmor = dmg * ap;
        armorLoss = Math.round((dmg - afterArmor) * 0.5);
        dmg = afterArmor;
      }
      if (hasCharm(target, 'ch_iron')) dmg *= 0.88;          // v3.5 铁壁徽章：受伤 -12%
      if (hasCharm(target, 'ch_jugg')) dmg *= 0.90;          // v4.6 重装徽章：受伤 -10%
      if (hasCharm(target, 'ch_medic')) dmg *= 0.95;         // v4.6 战地医师徽章：受伤 -5%
      dmg = Math.max(1, Math.round(dmg));
      target.hp = Math.max(0, target.hp - dmg);
      if (armorLoss > 0) target.armor = Math.max(0, target.armor - armorLoss);
      target.lastAttacker = p.id; target.lastHurtAt = now;   // v4.0：DoT 击杀归属最近攻击者

      // v3.9：肢体耐久（服务器权威）—— 手臂累计 65 / 腿累计 90 伤害 → 打断（广播给全房间，含本人）
      if (/^(arm|leg)[LR]$/.test(part) && target.alive) {
        target.limbDmg = target.limbDmg || {};
        if ((target.limbDmg[part] || 0) < 9999) {
          target.limbDmg[part] = (target.limbDmg[part] || 0) + dmg;
          const limbTh = part[0] === 'a' ? 65 : 90;
          if (target.limbDmg[part] >= limbTh) {
            target.limbDmg[part] = 9999;
            target.severed = target.severed || {}; target.severed[part] = true;
            room.broadcast({ t: 'limb', id: target.id, part, by: p.id });   // v3.9：断肢广播（受害者也收到 → 屏幕大出血 + 残障）
            statusApply(room, target, 'bleed', 20, /^leg/.test(part) ? 1.6 : 1.2);   // v4.0：断肢大出血 —— 持续掉血直到止血 / 重生
          }
        }
      }

      const weapon = String(msg.weapon || '').slice(0, 16);
      // v4.0：武器附带状态 / 重伤出血（服务器权威）
      if (weapon === 'molotov' || weapon === 'incendiary') statusApply(room, target, 'burn', 4, 1);
      else if (weapon === 'gas') statusApply(room, target, 'poison', 6, 1);
      else if (weapon === 'cryo') statusApply(room, target, 'frost', 6, 1);
      else if (weapon === 'stun') statusApply(room, target, 'stun', 3, 1);
      else if (raw >= 24 && Math.random() < 0.3) statusApply(room, target, 'bleed', 6 + Math.random() * 4, 0.55);
      room.send(target, {
        t: 'hurt', hp: target.hp, armor: target.armor, helmet: target.helmet,
        from: p.id, fromName: p.name, dmg, weapon, hs: part === 'head', part,
        x: p.pos.x, y: p.pos.y, z: p.pos.z,
      });

      if (target.hp <= 0 && target.alive) {
        target.hp = 0;
        p.kills += 1;
        p.score += 2;
        target.score = Math.max(0, target.score - 1);
        let reward = KILL_REWARD[weapon] !== undefined ? KILL_REWARD[weapon] : KILL_REWARD.default;
        if (hasCharm(p, 'ch_greed')) reward = Math.round(reward * 1.15);        // v3.5 贪婪徽章：击杀赏金 +15%
        p.money = Math.min(16000, p.money + reward);
        room.send(p, { t: 'money', v: p.money });
        if (hasCharm(p, 'ch_vital') && p.alive) { p.hp = Math.min(MAX_HP, p.hp + 25); room.send(p, { t: 'vital', hp: p.hp, armor: p.armor, helmet: p.helmet, alive: p.alive }); }   // 血玉徽章：击杀回 25 血
        room.broadcast({ t: 'kill', killer: p.id, killerName: p.name, victim: target.id, victimName: target.name, weapon, hs: part === 'head', reward });
        room.onPlayerDead(target);                       // v2.3：扣命 + 30 秒重生 + 通知
      }
      break;
    }
    // ══════════ v2.0：可破坏场景 / 搭建掩体（房间共享 + 广播给其他玩家）══════════
    case 'destr': {
      const id = String(msg.id || '');
      if (!id || id.length > 24 || !/^[A-Za-z][A-Za-z0-9_]*$/.test(id)) return;
      if (room.tb.has(id)) return;                               // v2.6：阵地建筑（指挥所 / 商店 / 复活点）必须走服务端权威伤害 tbHit，不接受直接 destr
      const kind = String(msg.kind || '').slice(0, 12);
      room.destroyed.add(id);
      room.broadcast({ t: 'destr', id, kind }, p.id);
      break;
    }
    case 'build': {
      const id = String(msg.id || '');
      const bp = String(msg.bp || '');
      if (!/^c[a-z0-9]{4,16}$/.test(id)) return;
      if (!['sandbag', 'wood', 'concrete', 'steel'].includes(bp)) return;
      if (typeof msg.x !== 'number' || typeof msg.z !== 'number' || typeof msg.yaw !== 'number') return;
      const x = msg.x, z = msg.z, yaw = msg.yaw;
      if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 336 || Math.abs(z) > 336) return;   // v2.3：整座岛的空地都可搭建
      if (!Number.isFinite(yaw)) return;
      if (room.mode === 'trench' && !room.inTrenchZone(p.team, x, z, 1)) return;   // v2.6：阵地战只能在自己阵地里搭掩体
      if (room.builds.has(id)) return;
      room.builds.set(id, { id, bp, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(3), by: p.id, name: p.name });
      room.broadcast({ t: 'build', id, bp, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(3), by: p.id, name: p.name }, p.id);
      break;
    }
    // ══════════ v4.63：玩家拆除自己搭建的掩体（仅建造者本人可拆；从房间共享清单移除并广播）══════════
    case 'unbuild': {
      const id = String(msg.id || '');
      const rec = room.builds.get(id);
      if (!rec || rec.by !== p.id) return;
      room.builds.delete(id);
      room.destroyed.add(id);
      room.broadcast({ t: 'unbuild', id, by: p.id, byName: p.name });
      break;
    }
    // ══════════ v2.6：寻墓模式 —— 圣物拾取 / 祭坛交付（服务端权威状态机）══════════
    case 'relic': {
      if (room.mode !== 'tomb' || room.phase !== 'live' || !p.alive) return;
      const act = msg.act === 'deposit' ? 'deposit' : 'pick';
      const r = room.relics.get(String(msg.id || ''));
      if (!r) return;
      const nowR = Date.now();
      if (nowR - (p.lastRelicAt || 0) < 350) return; p.lastRelicAt = nowR;
      if (act === 'pick') {
        if (r.state !== 'idle') return;
        if (Math.hypot(p.pos.x - r.x, p.pos.z - r.z) > TOMB_PICKUP_R || Math.abs((p.pos.y || 0) - r.y) > 3) return;
        // 一个人同时只能抱着一件圣物
        for (const o of room.relics.values()) if (o.state === 'carried' && o.by === p.id) return;
        r.state = 'carried'; r.by = p.id; r.byName = p.name; r.team = p.team;
        room.broadcast({ t: 'relic', act: 'update', id: r.id, state: 'carried', by: p.id, byName: p.name, team: p.team });
        room.broadcast({ t: 'sys', text: `${p.name} 拿起了圣物「${r.name}」—— 送回 B4 远古遗迹的祭坛！` });
        console.log(`[room ${room.id}] ${p.name} 拾取圣物 ${r.name}`);
      } else {
        if (r.state !== 'carried' || r.by !== p.id) return;
        const d = Math.hypot(p.pos.x - TOMB_DEPOSIT.x, p.pos.z - TOMB_DEPOSIT.z);
        if (d > TOMB_DEPOSIT.r || Math.abs((p.pos.y || 0) - TOMB_DEPOSIT.y) > 3.5) return;
        r.state = 'done'; r.by = ''; r.byName = '';
        room.tombScore[p.team] = (room.tombScore[p.team] || 0) + 1;
        room.broadcast({ t: 'relic', act: 'update', id: r.id, state: 'done', by: p.id, byName: p.name, team: p.team, score: room.tombScore, need: TOMB_NEED });
        room.broadcast({ t: 'sys', text: `🏺 ${p.name} 把圣物「${r.name}」供奉上了祭坛！（${p.team === 'T' ? 'T' : 'CT'} 队 ${room.tombScore[p.team]}/${TOMB_NEED}）` });
        room.send(p, { t: 'money', v: p.money });
        console.log(`[room ${room.id}] ${p.name} 交付圣物 ${r.name} → 比分 ${room.tombScore.T}:${room.tombScore.CT}`);
        if (room.tombScore[p.team] >= TOMB_NEED) { room.winnerName = p.name; room.endRound(p.team); }
      }
      break;
    }
    // ══════════ v4.65：阵地战 —— 夺旗（take 夺走敌方旗 / return 归位己方掉落旗；掉落、交付、判胜由服务器 tick 权威处理）══════════
    case 'flag': {
      if (room.mode !== 'trench' || room.phase !== 'live' || !p.alive || !room.flags) return;
      const nowF = Date.now();
      if (nowF - (p.lastFlagAt || 0) < 250) return; p.lastFlagAt = nowF;
      const act = msg.act === 'take' ? 'take' : msg.act === 'return' ? 'return' : '';
      if (act === 'take') {
        const ft = p.team === 'T' ? 'CT' : 'T';        // 只能夺敌方旗帜
        const f = room.flags[ft];
        if (!f || (f.state !== 'home' && f.state !== 'dropped')) return;
        if (Math.hypot(p.pos.x - f.x, p.pos.z - f.z) > TRENCH_FLAG.pickupR + 1.0) return;   // 距离校验（防远距乱报）
        for (const t2 of ['T', 'CT']) if (room.flags[t2].state === 'taken' && room.flags[t2].by === p.id) return;   // 不能同时扛两面旗
        f.state = 'taken'; f.by = p.id; f.byName = p.name; f.x = +p.pos.x.toFixed(2); f.z = +p.pos.z.toFixed(2); f.droppedAt = 0;
        room.broadcast({ t: 'flag', act: 'take', team: ft, by: p.id, byName: p.name, x: f.x, z: f.z, exposed: !!f.exposed });
        room.broadcast({ t: 'sys', text: `🚩 ${p.name} 夺走了${ft === 'T' ? 'T' : 'CT'} 队的阵地旗帜！冲回己方指挥所 8m 内即可交付得分（携旗移速 ×0.88）` });
        console.log(`[room ${room.id}] 🚩 ${p.name}(${p.team}) 夺走 ${ft} 队旗帜`);
        return;
      }
      if (act === 'return') {
        const f = room.flags[p.team];                  // 只能归位己方掉落的旗
        if (!f || f.state !== 'dropped') return;
        if (Math.hypot(p.pos.x - f.x, p.pos.z - f.z) > TRENCH_FLAG.pickupR + 1.0) return;
        const b = TRENCH_FLAG.home[p.team];
        f.state = 'home'; f.by = ''; f.byName = ''; f.x = b.x; f.z = b.z; f.droppedAt = 0;
        room.broadcast({ t: 'flag', act: 'return', team: p.team, by: p.id, byName: p.name, x: f.x, z: f.z });
        room.broadcast({ t: 'sys', text: `🏳 ${p.name} 把己方旗帜重新插回了旗杆` });
      }
      break;
    }
    // ══════════ v2.6 / v3.0：阵地战 —— 搭建各种工事 / 野战商店 / 前线复活点（扣款 + 己方阵地校验 + 数量上限）══════════
    case 'tb': {
      if (room.mode !== 'trench' || room.phase !== 'live' || !p.alive) return;
      const want = String(msg.kind || '');
      const kind = Object.prototype.hasOwnProperty.call(TRENCH.tbCost, want) ? want : null;   // v3.0：白名单 = tbCost 里的全部工事 / 建筑（不含系统指挥所 hq）
      if (!kind) return;
      const x = Number(msg.x), z = Number(msg.z), yaw = Number(msg.yaw) || 0;
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      const deny = (why) => room.send(p, { t: 'tb', act: 'deny', why });
      if (!room.inTrenchZone(p.team, x, z, 0)) { deny('只能在己方阵地（地面光圈范围内）修筑工事'); return; }
      const b = TRENCH.base[p.team];
      if (Math.hypot(x - b.x, z - b.z) < 7.0) { deny('离指挥所太近了（指挥所周围 7m 内不能搭建）'); return; }
      const nowTb = Date.now();
      if (nowTb - (p.lastTbAt || 0) < 400) return; p.lastTbAt = nowTb;
      const gap = TRENCH.tbGap[kind] || 5.5;
      let alive = 0;
      for (const s of room.tb.values()) {
        if (!s.alive) continue;
        if (s.team === p.team && s.kind === kind) alive++;
        if (Math.hypot(s.x - x, s.z - z) < gap) { deny(`离其他工事太近了（「${TB_KIND_CN[kind]}」至少相距 ${gap}m）`); return; }
      }
      if (alive >= TRENCH.tbLimit[kind]) { deny(`己方最多同时存在 ${TRENCH.tbLimit[kind]} 座「${TB_KIND_CN[kind]}」`); return; }
      const cost = TRENCH.tbCost[kind];
      if (p.money < cost) { room.send(p, { t: 'money', v: p.money, denied: `余额不足：「${TB_KIND_CN[kind]}」需要 $${cost}` }); return; }
      p.money -= cost;
      room.send(p, { t: 'money', v: p.money });
      const id = 'tb' + (room.nextTb++);
      const rec = { id, kind, team: p.team, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(3), hp: TRENCH.tbHp[kind], max: TRENCH.tbHp[kind], alive: true, by: p.id, name: p.name };
      room.tb.set(id, rec);
      room.broadcast({ t: 'tb', act: 'add', ...rec });
      room.broadcast({ t: 'sys', text: `🏗 ${p.name} 在${p.team === 'T' ? 'T' : 'CT'}阵地修筑了「${TB_KIND_CN[kind]}」（-$${cost}）` });
      console.log(`[room ${room.id}] ${p.name} 修筑 ${kind} #${id} @(${rec.x},${rec.z}) 余 $${p.money}`);
      break;
    }
    // ══════════ v2.6：阵地战 —— 建筑受击 / 摧毁（服务端权威 HP，摧毁指挥所直接判负）══════════
    case 'tbHit': {
      if (room.mode !== 'trench' || room.phase !== 'live' || !p.alive) return;
      const rec = room.tb.get(String(msg.id || ''));
      if (!rec || !rec.alive) return;
      const nowH = Date.now();
      if (nowH - (p.lastTbHitAt || 0) < 40) return; p.lastTbHitAt = nowH;
      const dmg = Math.max(1, Math.min(320, Math.round(Number(msg.dmg) || 0)));
      rec.hp = Math.max(0, rec.hp - dmg);
      room.broadcast({ t: 'tb', act: 'hit', id: rec.id, hp: Math.round(rec.hp), by: p.id });
      if (rec.hp <= 0) {
        rec.alive = false;
        room.broadcast({ t: 'tb', act: 'destroy', id: rec.id, kind: rec.kind, team: rec.team, by: p.id, byName: p.name });
        room.broadcast({ t: 'sys', text: `💥 ${p.name} 摧毁了${rec.team === 'T' ? 'T' : 'CT'}阵营的「${TB_KIND_CN[rec.kind]}」！` });
        console.log(`[room ${room.id}] ${p.name} 摧毁 ${rec.kind} ${rec.id}（${rec.team}）`);
        if (rec.kind === 'hq') {   // v4.65：摧毁指挥所不再直接判负 —— 改为移除该队旗杆护盾（夺旗读条 4.0s → 1.5s）
          const f = room.flags && room.flags[rec.team];
          if (f) f.exposed = true;
          const cn = rec.team === 'T' ? 'T' : 'CT';
          room.broadcast({ t: 'flag', act: 'exposed', team: rec.team });
          room.broadcast({ t: 'sys', text: `🏛 ${cn} 队指挥所被摧毁！${cn} 队旗杆失去护盾 —— 夺旗读条 4.0s → 1.5s（本局胜负由夺旗 ${TRENCH_FLAG.need} 分 / 命数决定）` });
          console.log(`[room ${room.id}] 🏛 ${cn} 指挥所被毁 → 旗杆暴露`);
        }
      }
      break;
    }
    // ══════════ v4.63：阵地战 —— 己方主动拆除工事（服务端校验阵营 / 非指挥所，返还 50% 资金并广播 remove）══════════
    case 'tbSell': {
      if (room.mode !== 'trench' || room.phase !== 'live' || !p.alive) return;
      const rec = room.tb.get(String(msg.id || ''));
      if (!rec || !rec.alive || rec.kind === 'hq' || rec.team !== p.team) return;
      const nowS = Date.now();
      if (nowS - (p.lastTbSellAt || 0) < 250) return; p.lastTbSellAt = nowS;
      rec.alive = false; rec.hp = 0;
      const refund = Math.floor((TRENCH.tbCost[rec.kind] || 0) * 0.5);
      p.money = Math.min(16000, p.money + (refund || 0));
      room.send(p, { t: 'money', v: p.money });
      room.broadcast({ t: 'tb', act: 'remove', id: rec.id, kind: rec.kind, team: rec.team, by: p.id, byName: p.name, refund });
      room.broadcast({ t: 'sys', text: `🔧 ${p.name} 拆除了己方「${TB_KIND_CN[rec.kind]}」，返还 $${refund}` });
      console.log(`[room ${room.id}] ${p.name} 拆除 ${rec.kind} ${rec.id}（返还 $${refund}）`);
      break;
    }
    // ══════════ v1.8：载具位置联机同步（谁开谁上报，服务器记录占用者并转发给其他人）══════════
    case 'veh': {
      const id = String(msg.id || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
      if (!id || typeof msg.x !== 'number' || typeof msg.z !== 'number') return;
      const num = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));
      const x = +num(msg.x, -346, 346).toFixed(2), y = +num(msg.y, -5, 140).toFixed(2), z = +num(msg.z, -346, 346).toFixed(2);
      let q = Array.isArray(msg.q) && msg.q.length === 4 ? msg.q.map(v => +num(v, -1.01, 1.01).toFixed(3)) : null;
      const act = msg.act === 'claim' ? 'claim' : msg.act === 'release' ? 'release' : 'pose';
      let cur = room.vehicles.get(id);
      if (!cur) { cur = { id, x, y, z, q: q || [0, 0, 0, 1], owner: '', ownerName: '', at: 0 }; room.vehicles.set(id, cur); }
      if (act === 'claim') {
        if (cur.owner && cur.owner !== p.id) {                       // 已被别人占着 → 拒绝
          room.send(p, { t: 'vehDeny', id, by: cur.ownerName || '其他玩家' });
          return;
        }
        cur.owner = p.id; cur.ownerName = p.name; cur.x = x; cur.y = y; cur.z = z; cur.q = q || cur.q; cur.at = Date.now();
        room.broadcast({ t: 'veh', id, x, y, z, q: cur.q, owner: p.id, ownerName: p.name, end: 0 });   // 含车主本人（作为「占用成功」确认）
        break;
      }
      if (cur.owner !== p.id) return;                              // 不是占用者不能改这辆车的位置
      if (act === 'release') {
        cur.x = x; cur.y = y; cur.z = z; cur.q = q || cur.q;
        const vx = +num(msg.vx, -60, 60).toFixed(2), vy = +num(msg.vy, -30, 30).toFixed(2), vz = +num(msg.vz, -60, 60).toFixed(2);
        cur.owner = ''; cur.ownerName = ''; cur.at = Date.now();
        room.broadcast({ t: 'veh', id, x, y, z, q: cur.q, owner: '', end: 1, vx, vy, vz }, p.id);
        break;
      }
      const now = Date.now();
      if (now - cur.at < 35) return;                               // 位置包限流（最快 ~28Hz）
      cur.x = x; cur.y = y; cur.z = z; if (q) cur.q = q; cur.at = now;
      room.broadcast({ t: 'veh', id, x, y, z, q: cur.q, owner: p.id, ownerName: p.name, spd: +num(msg.spd, 0, 60).toFixed(1), end: 0 }, p.id);
      break;
    }
    // ══════════ v1.6：联机警力（通缉等级广播 + 警察伤害服务器权威结算）══════════
    case 'wanted': {
      // 客户端本地警力系统算出的通缉等级（0~5）→ 服务器记下来并广播给全房间（所有人的警察都会去追捕）
      if (!p.alive) { if (p.wanted) { p.wanted = 0; room.broadcast({ t: 'wanted', id: p.id, name: p.name, w: 0 }); } return; }
      const w = Math.max(0, Math.min(5, Math.floor(Number(msg.w) || 0)));
      if (w === p.wanted) return;
      if (room.phase !== 'live') { p.wanted = 0; return; }      // 只有回合进行中才接受通缉
      p.wanted = w;
      room.broadcast({ t: 'wanted', id: p.id, name: p.name, w });
      if (w > 0) console.log(`[room ${room.id}] ★ ${p.name} 被通缉 ★${w}`);
      break;
    }
    case 'police_hit': {
      // 玩家被本地警员开枪命中 → 服务器校验（回合进行中 / 本人确有通缉 / 节流）后代为扣血并回发 hurt
      if (!p.alive) return;
      if (room.phase !== 'live') return;
      if (!(p.wanted > 0)) return;                               // 没被通缉的玩家不可能被警察打（防乱报）
      const nowP = Date.now();
      if (nowP - (p.lastPoliceHitAt || 0) < 220) return;         // 220ms 节流（警员开火间隔 0.62~1.12s）
      p.lastPoliceHitAt = nowP;
      let dmg = Math.max(1, Math.min(15, Math.round(Number(msg.dmg) || 0)));
      let armorLoss = 0;
      if (p.armor > 0) { armorLoss = Math.min(p.armor, Math.ceil(dmg * 0.5)); p.armor -= armorLoss; dmg -= armorLoss; }
      if (hasCharm(p, 'ch_iron')) dmg *= 0.88;                 // v3.5 铁壁徽章：对警员子弹同样减伤 12%
      dmg = Math.max(0, dmg);
      p.hp = Math.max(0, p.hp - dmg);
      const cname = sanitizeName(msg.name || '警员');
      const fx = Number.isFinite(+msg.x) ? +msg.x : p.pos.x, fz = Number.isFinite(+msg.z) ? +msg.z : p.pos.z;
      room.send(p, {
        t: 'hurt', hp: p.hp, armor: p.armor, helmet: p.helmet,
        from: '', fromName: cname, dmg: Math.max(1, dmg), weapon: 'glock', hs: false, part: 'body', x: fx, z: fz,
      });
      if (p.hp <= 0 && p.alive) {
        p.score = Math.max(0, p.score - 1);
        room.broadcast({ t: 'kill', killer: '', killerName: cname, victim: p.id, victimName: p.name, weapon: 'glock', hs: false, reward: 0 });
        room.onPlayerDead(p);                            // v2.3：被警察打死同样扣命 + 30 秒重生
        console.log(`[room ${room.id}] 警员击倒了 ${p.name}（剩余 ${p.lives} 条命）`);
      }
      break;
    }
    case 'fx': {
      // v3.1：功能道具状态广播（光学迷彩 cloak）——
      // v3.5：扩展为「徽章主动技能视觉」（震地 / 疾影 / 圣盾 / 贯日 / 血怒）—— 限频后转发给房间其他人
      const nowFx = Date.now();
      if (msg.kind === 'cloak') {
        if (nowFx - (p.lastFxAt || 0) < 220) return;
        p.lastFxAt = nowFx;
        const dur = Math.max(0, Math.min(15, Number(msg.dur) || 0));
        room.broadcast({ t: 'fx', id: p.id, kind: 'cloak', dur }, p.id);
        return;
      }
      if (!CHARM_FX_KINDS.has(msg.kind) || !p.alive) return;
      if (nowFx - (p.lastCharmFxAt || 0) < 260) return;
      p.lastCharmFxAt = nowFx;
      const fin = (v) => Number.isFinite(+v) ? +v : 0;
      const out = { t: 'fx', id: p.id, kind: msg.kind };
      if (msg.kind === 'charm_quake') { out.x = fin(msg.x); out.y = fin(msg.y); out.z = fin(msg.z); out.r = Math.max(1, Math.min(12, fin(msg.r) || 4)); }
      else if (msg.kind === 'charm_blitz') { out.x = fin(msg.x); out.y = fin(msg.y); out.z = fin(msg.z); out.dx = fin(msg.dx); out.dz = fin(msg.dz); out.d = Math.max(1, Math.min(24, fin(msg.d) || 6)); }
      else if (msg.kind === 'charm_ward') { out.x = fin(msg.x); out.y = fin(msg.y); out.z = fin(msg.z); out.dur = Math.max(1, Math.min(12, fin(msg.dur) || 5)); }
      else if (msg.kind === 'charm_rail') { out.fx = fin(msg.fx); out.fy = fin(msg.fy); out.fz = fin(msg.fz); out.tx = fin(msg.tx); out.ty = fin(msg.ty); out.tz = fin(msg.tz); }
      else if (msg.kind === 'charm_fury') { out.x = fin(msg.x); out.y = fin(msg.y); out.z = fin(msg.z); out.dur = Math.max(1, Math.min(14, fin(msg.dur) || 6)); }
      room.broadcast(out, p.id);
      break;
    }
    case 'charms': {
      // v4.7：同步装配的徽章（2 槽 · 白名单校验 · 上限 2）→ 写入席位（重进续接）→ 广播 roster
      const list = sanitizeCharms(msg.list || msg.charms);
      const old = Array.isArray(p.charms) ? p.charms : [];
      if (list.length === old.length && list.every((x, i) => x === old[i])) return;
      p.charms = list;
      room.saveSeat(p);
      room.broadcast({ t: 'roster', players: room.roster() });
      break;
    }
    case 'skillHit': {
      // v3.5：徽章主动技能多目标结算（震地 / 疾影 / 贯日等）—— 服务器权威扣血、护甲、击杀、赏金、命数
      if (!p.alive || room.phase !== 'live') return;
      const nowS = Date.now();
      if (nowS - (p.lastSkillHitAt || 0) < 180) return;        // 防连发乱报（技能本身 cd ≥ 12s）
      const targets = Array.isArray(msg.targets) ? msg.targets.slice(0, 8) : [];
      if (!targets.length) return;
      p.lastSkillHitAt = nowS;
      const weapon = String(msg.weapon || 'charm').slice(0, 16);
      const ap = Math.max(0.3, Math.min(1, +msg.ap || 0.9));
      for (const tmsg of targets) {
        const target = room.players.get(tmsg && tmsg.id);
        if (!target || target.id === p.id || target.spec || !target.alive) continue;
        if (target.team === p.team) continue;
        const dx = target.pos.x - p.pos.x, dz = target.pos.z - p.pos.z;
        if (dx * dx + dz * dz > 90 * 90) continue;              // 90m 距离校验（贯日 70m）
        const raw = Math.max(1, Math.min(140, +tmsg.dmg || 0));
        const part = tmsg.part === 'head' ? 'head' : tmsg.part === 'legs' ? 'legs' : 'body';
        let mult = part === 'head' ? 4 : part === 'legs' ? 0.75 : 1;
        let dmg = raw * mult, armorLoss = 0;
        const armored = target.armor > 0 && !(part === 'head' && !target.helmet);
        if (armored) { const afterArmor = dmg * ap; armorLoss = Math.round((dmg - afterArmor) * 0.5); dmg = afterArmor; }
        if (hasCharm(target, 'ch_iron')) dmg *= 0.88;          // 铁壁减伤
        dmg = Math.max(1, Math.round(dmg));
        target.hp = Math.max(0, target.hp - dmg);
        if (armorLoss > 0) target.armor = Math.max(0, target.armor - armorLoss);
        room.send(target, {
          t: 'hurt', hp: target.hp, armor: target.armor, helmet: target.helmet,
          from: p.id, fromName: p.name, dmg, weapon, hs: part === 'head', part,
          x: p.pos.x, y: p.pos.y, z: p.pos.z,
        });
        if (target.hp <= 0 && target.alive) {
          p.kills += 1; p.score += 2; target.score = Math.max(0, target.score - 1);
          let reward = SKILL_KILL_REWARD;
          if (hasCharm(p, 'ch_greed')) reward = Math.round(reward * 1.15);
          p.money = Math.min(16000, p.money + reward);
          room.send(p, { t: 'money', v: p.money });
          if (hasCharm(p, 'ch_vital') && p.alive) { p.hp = Math.min(MAX_HP, p.hp + 25); room.send(p, { t: 'vital', hp: p.hp, armor: p.armor, helmet: p.helmet, alive: p.alive }); }
          room.broadcast({ t: 'kill', killer: p.id, killerName: p.name, victim: target.id, victimName: target.name, weapon, hs: part === 'head', reward });
          room.onPlayerDead(target);
        }
      }
      break;
    }
    case 'shoot': {
      // 仅用于给其他人播放枪声/枪口焰
      if (!p.alive) return;
      p.lastShotAt = Date.now();
      room.broadcast({ t: 'shot', id: p.id, weapon: String(msg.w || '').slice(0, 16) }, p.id);
      break;
    }
    case 'boom': {
      // 投掷物爆炸：只做视觉 / 致盲广播，伤害由投掷者客户端结算（v3.7：8 种手雷 kind 白名单）
      if (msg.x === undefined || !p.alive) return;
      const kind = String(msg.kind || 'he').slice(0, 10);
      if (!BOOM_KINDS.has(kind)) return;
      const bx = +msg.x, by = +msg.y, bz = +msg.z;
      room.broadcast({
        t: 'boom', kind, id: p.id,
        x: bx, y: by, z: bz,
      }, p.id);
      // v4.0：手雷落地 → 区域危害 / 范围状态（服务器权威，客户端只做视觉）
      const nowB = Date.now();
      const addZone = (zkind, radius, life, sidDur, pow) => { room.hzones.push({ kind: zkind, x: bx, y: by, z: bz, radius, life, sidDur, pow: pow || 1, owner: p.id, team: p.team, nextTick: 0 }); };
      const forTargets = (radius, cb, includeSelf) => {
        for (const pl of room.players.values()) {
          if (!pl.alive || pl.spec) continue;
          if (pl.team === p.team && (pl.id !== p.id || !includeSelf)) continue;   // 敌方 + （可选）投放者自己
          if (Math.abs((pl.pos.y || 0) - (p.pos.y || 0)) > 4) continue;
          const d = Math.hypot(pl.pos.x - bx, pl.pos.z - bz);
          if (d <= radius) cb(pl, d);
        }
      };
      if (kind === 'molotov' || kind === 'incendiary') {
        addZone('burn', kind === 'incendiary' ? 3.8 : 3.4, kind === 'incendiary' ? 8 : 7, 1.8, 1);
      } else if (kind === 'gas') {
        addZone('poison', 4.6, 12, 1.7, 1);
      } else if (kind === 'smoke') {
        addZone('smoke', 4.6, 16, 1.0, 1);
      } else if (kind === 'cryo') {
        forTargets(6.5, (pl) => { statusApply(room, pl, 'frost', 8, 1); pl.lastAttacker = p.id; pl.lastHurtAt = nowB; }, true);
      } else if (kind === 'stun') {
        forTargets(9, (pl) => statusApply(room, pl, 'stun', 2.8, 1), true);
      } else if (kind === 'he' || kind === 'frag') {
        const R = kind === 'frag' ? 10.5 : 8.5;
        forTargets(R, (pl, d) => {
          if (d < R * 0.62) { statusApply(room, pl, 'concuss', 2.6 + 4.2 * (1 - d / (R * 0.62)), 1); pl.lastAttacker = p.id; pl.lastHurtAt = nowB; }
          if (d < R * 0.36) statusApply(room, pl, 'knockdown', 1.4 + 1.3 * (1 - d / (R * 0.36)), 1);
          if (d < R * 0.45) statusApply(room, pl, 'burn', 3.2, 1);
        }, true);
      }
      break;
    }
    case 'c4': {
      // v3.7：C4 埋设（客户端按住左键 3.2s 完成后上报；服务器校验后广播权威状态）
      if (msg.act !== 'plant' || !p.alive || p.spec) return;
      if (room.mode && room.mode !== 'classic') { room.send(p, { t: 'c4', act: 'deny', msg: 'C4 只能在经典团战模式安放' }); return; }
      if (p.team !== 'T') { room.send(p, { t: 'c4', act: 'deny', msg: '只有恐怖分子 T 能安放 C4' }); return; }
      if (room.phase !== 'live') { room.send(p, { t: 'c4', act: 'deny', msg: '现在不能安放 C4' }); return; }
      if (room.c4) { room.send(p, { t: 'c4', act: 'deny', msg: '场上已经有一颗 C4 了' }); return; }
      const x = +msg.x, y = +msg.y, z = +msg.z;
      if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return;
      if (Math.hypot(x - p.pos.x, z - p.pos.z) > C4_NEAR || Math.abs(y - p.pos.y) > 4) return;
      const now = Date.now();
      room.c4 = { x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), team: 'T', by: p.id, byName: p.name, plantedAt: now, explodeAt: now + C4_FUSE * 1000, defusing: null };
      room.broadcast({ t: 'c4', act: 'planted', x: room.c4.x, y: room.c4.y, z: room.c4.z, team: 'T', by: p.id, byName: p.name, explodeAt: room.c4.explodeAt, left: C4_FUSE * 1000 });
      room.broadcast({ t: 'sys', text: `💣 ${p.name} 安放了 C4 炸弹 —— ${C4_FUSE} 秒后引爆！反恐精英快去拆弹（靠近后按住 F ${C4_DEFUSE_T} 秒）` });
      console.log(`[room ${room.id}] 💣 ${p.name} 安放 C4 @(${room.c4.x}, ${room.c4.z}) —— ${C4_FUSE}s 后引爆`);
      break;
    }
    case 'c4d': {
      // v3.7：CT 拆弹（按住 F 开始 / 松开取消）；进度与完成由服务器 tickC4 权威计时
      if (!p.alive || p.spec || !room.c4 || room.phase !== 'live') return;
      const c = room.c4;
      if (msg.on) {
        if (p.team === c.team) return;
        if (Math.hypot(p.pos.x - c.x, p.pos.z - c.z) > C4_NEAR) { room.send(p, { t: 'c4', act: 'defuseCancel' }); return; }
        if (c.defusing && c.defusing.by !== p.id) return;
        c.defusing = { by: p.id, byName: p.name, startedAt: Date.now() };
        room.broadcast({ t: 'c4', act: 'defusing', by: p.id, byName: p.name, prog: 0, total: C4_DEFUSE_T });
        room.broadcast({ t: 'sys', text: `✂ ${p.name} 正在拆除 C4 炸弹（${C4_DEFUSE_T} 秒）…` });
      } else if (c.defusing && c.defusing.by === p.id) {
        c.defusing = null;
        room.broadcast({ t: 'c4', act: 'defuseCancel' });
      }
      break;
    }
    case 'chat': {
      const text = String(msg.text || '').replace(/[\r\n]/g, ' ').trim().slice(0, 80);
      if (!text) return;
      const cmd = text.toLowerCase();
      if (p.spec && (cmd === '/t' || cmd === '/ct' || cmd === '/role' || cmd.startsWith('/role ') || cmd === '/move' || cmd.startsWith('/move '))) {
        room.send(p, { t: 'sys', text: '观战者不能换队 / 转职 / 搬人（可以聊天；输入 /room 新房间号 可换去别的房间观战）' });
        return;
      }
      if (cmd === '/t' || cmd === '/ct') {
        const nt = cmd === '/t' ? 'T' : 'CT';
        if (p.team !== nt) {   // v4.58：存活时预约换队（阵亡重生 / 下一局生效），其余情况立即生效
          p.auto = false; p.pendingTeam = '';
          if (room.phase === 'waiting' || room.phase === 'end' || !p.alive) {
            p.team = nt;
            room.assignSpawns();
            room.broadcast({ t: 'roster', players: room.roster() });
            room.broadcast({ t: 'sys', text: `${p.name} 切换到了${nt === 'T' ? '恐怖分子 T' : '反恐精英 CT'}` });
            if (p.alive) room.send(p, { t: 'spawn', x: p.spawn.x, y: p.spawn.y, z: p.spawn.z, yaw: p.spawn.yaw, reset: true, round: room.round, phase: room.phase });
          } else {
            p.pendingTeam = nt;
            room.send(p, { t: 'sys', text: `已预约换队 → ${nt === 'T' ? '恐怖分子 T' : '反恐精英 CT'}（阵亡重生或下一局生效；再输一次 /撤换 可取消）` });
            room.broadcast({ t: 'roster', players: room.roster() });
          }
        }
        return;
      }
      if (cmd === '/撤换' || cmd === '/cancel') {
        if (p.pendingTeam) { p.pendingTeam = ''; room.send(p, { t: 'sys', text: '已取消预约换队' }); room.broadcast({ t: 'roster', players: room.roster() }); }
        return;
      }
      // v3.2：/room <新房间> 自己换房间；/move <玩家名> <新房间> 由服务器把某个玩家移到别的房间
      if (cmd === '/room' || cmd.startsWith('/room ')) {
        const to = text.slice(5).trim();
        if (!to) { room.send(p, { t: 'sys', text: `当前房间：${room.id}（用法：/room 新房间号 · 把自己移到另一个房间）` }); return; }
        movePlayer(room, p, to, '自己');
        return;
      }
      if (cmd === '/move' || cmd.startsWith('/move ')) {
        const parts = text.slice(5).trim().split(/\s+/).filter(Boolean);
        if (parts.length < 2) { room.send(p, { t: 'sys', text: '用法：/move 玩家名 新房间号（服务器改房间）' }); return; }
        const who = parts[0];
        const tgt = [...room.players.values()].find(x => x.name === who || x.id === who);
        if (!tgt) { room.send(p, { t: 'sys', text: `没找到玩家「${who}」（房间内：${[...room.players.values()].map(x => x.name).join('、') || '无'}）` }); return; }
        movePlayer(room, tgt, parts.slice(1).join(''), p.name);
        return;
      }
      // v1.9：/role <id> 转职（等待期或阵亡时），/role 查看可选职业
      if (cmd === '/role' || cmd.startsWith('/role ')) {
        if (room.phase !== 'waiting' && room.phase !== 'end' && p.alive) { room.send(p, { t: 'sys', text: '只能在等待期或阵亡等待重生时转职' }); return; }
        const rid = text.slice(5).trim().toLowerCase();
        if (ROLE_WEAPONS[rid]) {
          p.role = rid;
          room.broadcast({ t: 'roster', players: room.roster() });
          room.broadcast({ t: 'sys', text: `${p.name} 转职为 ${ROLE_NAMES[rid]}` });
          room.send(p, { t: 'reroll', role: rid });
        } else {
          room.send(p, { t: 'sys', text: `可选职业：${Object.keys(ROLE_WEAPONS).map((k) => `${k} ${ROLE_NAMES[k]}`).join(' / ')}（例：/role sniper）` });
        }
        return;
      }
      room.broadcast({ t: 'chat', from: p.id, name: p.name, team: p.team, text, spec: p.spec ? 1 : 0 });
      break;
    }
    case 'buy': {
      const item = String(msg.item || '');
      const price = PRICES[item];
      if (price === undefined) return;
      if (room.phase === 'waiting') return;           // v2.3：局内（含阵亡等待重生、结算展示）随时可买
      // v2.6：阵地战 —— 活着时只能在己方阵地内、或己方活着的「野战商店」9m 内购买；阵亡等待重生时随时可买
      if (room.mode === 'trench' && p.alive) {
        const okZone = room.inTrenchZone(p.team, p.pos.x, p.pos.z, 2);
        if (!okZone && !room.nearAliveShop(p.team, p.pos.x, p.pos.z, 9)) {
          room.send(p, { t: 'money', v: p.money, denied: '阵地战：只能在己方阵地内或己方「野战商店」9m 内购买（阵亡等待时也能买）' });
          return;
        }
      }
      if (item === 'c4' && room.mode && room.mode !== 'classic') { room.send(p, { t: 'money', v: p.money, denied: 'C4 只能在经典团战模式购买' }); return; }
      const need = TEAM_ONLY[item];
      if (need && need !== p.team) { if (item === 'c4') room.send(p, { t: 'money', v: p.money, denied: '只有恐怖分子 T 能携带 C4（CT 负责拆弹）' }); return; }
      if (!roleAllows(p.role, item)) { room.send(p, { t: 'money', v: p.money, denied: `「${ROLE_NAMES[p.role] || '该职业'}」不能使用该武器` }); return; }   // v1.9：职业武器限制
      if (item === 'kevlar' && p.armor >= 100) return;
      if (item === 'helmet' && p.helmet) return;
      if (p.money < price) { room.send(p, { t: 'money', v: p.money, denied: '余额不足' }); return; }
      p.money -= price;
      if (item === 'kevlar') { p.armor = 100; }
      if (item === 'helmet') { p.armor = 100; p.helmet = true; }
      room.send(p, { t: 'money', v: p.money });
      room.send(p, { t: 'vital', hp: p.hp, armor: p.armor, helmet: p.helmet, alive: p.alive });
      room.send(p, { t: 'bought', item });
      break;
    }
    case 'spend': {
      // v1.2 物品商店：客户端购买道具时扣款（道具由客户端背包管理）
      const amt = Math.max(0, Math.min(20000, Math.round(Number(msg.amt) || 0)));
      if (!amt) return;
      if (p.money < amt) { room.send(p, { t: 'money', v: p.money, denied: '余额不足' }); return; }
      p.money -= amt;
      room.send(p, { t: 'money', v: p.money });
      break;
    }
    case 'earn': {
      // v1.2 物品回收 / 出售：客户端出售物品后加钱（单次上限 20000）
      const amt = Math.max(0, Math.min(20000, Math.round(Number(msg.amt) || 0)));
      if (!amt) return;
      p.money += amt;
      room.send(p, { t: 'money', v: p.money });
      break;
    }
    case 'cure': {
      // v4.0：解药 / 强心针 —— 客户端使用解毒剂 / 急救包 / 强心针后通知服务器清除对应负面状态
      if (!p.alive || !p.status) return;
      let ch = false;
      if (msg.all) { for (const id of Object.keys(p.status)) { delete p.status[id]; ch = true; } }
      else { const id = String(msg.id || '').slice(0, 16); if (ST_SERVER.has(id) && p.status[id]) { delete p.status[id]; ch = true; } }
      if (ch) statusSend(room, p);
      break;
    }
    case 'heal': {
      // v1.2 医疗物品 / 防弹插板：限幅回复生命与护甲（400ms 节流）
      if (!p.alive) return;
      const nowH = Date.now();
      if (p.lastHealAt && nowH - p.lastHealAt < 400) return;
      p.lastHealAt = nowH;
      const hpAdd = Math.max(0, Math.min(100, Math.round(Number(msg.hp) || 0)));
      const arAdd = Math.max(0, Math.min(100, Math.round(Number(msg.armor) || 0)));
      p.hp = Math.min(100, p.hp + hpAdd);
      p.armor = Math.min(100, p.armor + arAdd);
      // v4.0：治疗物品解除状态（cure: ['bleed'] / 'all' 清空负面状态；regen 由客户端本地处理）
      if (msg.cure && p.status) {
        const list = msg.cure === 'all' ? Object.keys(p.status) : (Array.isArray(msg.cure) ? msg.cure : []);
        let ch = false;
        for (const id of list) if (ST_SERVER.has(id) && p.status[id]) { delete p.status[id]; ch = true; }
        if (ch) statusSend(room, p);
      }
      room.send(p, { t: 'vital', hp: p.hp, armor: p.armor, helmet: p.helmet, alive: p.alive });
      break;
    }
    case 'team': {
      // v4.58：暂停面板换队 —— 等待期 / 结算期 / 阵亡时立即生效；回合进行中且存活 → 预约换队（阵亡重生或下一局生效）
      const nt = msg.team === 'T' || msg.team === 'CT' ? msg.team : null;
      if (!nt) return;
      p.auto = false;                                   // 手动换队 → 不再参与自动平衡
      if (nt === p.team) { p.pendingTeam = ''; room.broadcast({ t: 'roster', players: room.roster() }); return; }
      if (room.phase === 'waiting' || room.phase === 'end' || !p.alive) {
        p.team = nt; p.pendingTeam = '';
        room.assignSpawns();
        room.saveSeat(p);
        room.broadcast({ t: 'roster', players: room.roster() });
        room.broadcast({ t: 'sys', text: `🔄 ${p.name} 换队 → ${nt === 'T' ? '恐怖分子 T' : '反恐精英 CT'}` });
        if (p.alive && room.phase !== 'end') room.send(p, { t: 'spawn', x: p.spawn.x, y: p.spawn.y, z: p.spawn.z, yaw: p.spawn.yaw, reset: true, round: room.round, phase: room.phase, armor: p.armor, helmet: p.helmet, lives: p.lives });
      } else {
        p.pendingTeam = nt;
        room.send(p, { t: 'sys', text: `已预约换队 → ${nt === 'T' ? '恐怖分子 T' : '反恐精英 CT'}（你阵亡重生或下一局开始时生效）` });
        room.broadcast({ t: 'roster', players: room.roster() });
      }
      break;
    }
    // ══════════ v4.58：暂停面板联机功能 —— 改名 / 转职 / 请求平衡 ══════════
    case 'rename': {
      let nm = sanitizeName(String(msg.name || '').replace(/[\u3000]/g, ' ').trim().slice(0, 12));
      const taken = new Set([...room.players.values()].filter(x => x !== p).map(x => x.name));
      if (taken.has(nm)) { let i = 2; while (taken.has(nm.slice(0, 11) + i)) i++; nm = nm.slice(0, 11) + i; }
      if (!nm || nm === p.name) { room.broadcast({ t: 'roster', players: room.roster() }); break; }
      const oldN = p.name; p.name = nm;
      room.saveSeat(p);
      if (room.boxes) for (const b of room.boxes.values()) if (b.owner === oldN) b.owner = nm;
      if (Array.isArray(room.relics)) for (const r of room.relics) if (r.carrier === p.id) r.carrierName = nm;
      room.broadcast({ t: 'roster', players: room.roster() });
      room.broadcast({ t: 'sys', text: `✏ ${oldN} 改名为 ${nm}` });
      room.send(p, { t: 'renamed', name: nm, old: oldN, team: p.team, pendingTeam: p.pendingTeam || '' });
      break;
    }
    case 'role': {
      const rid = String(msg.role || '').toLowerCase();
      if (!ROLE_WEAPONS[rid]) { room.send(p, { t: 'sys', text: `可选职业：${Object.keys(ROLE_WEAPONS).join(' / ')}` }); return; }
      if (room.phase !== 'waiting' && room.phase !== 'end' && p.alive) { room.send(p, { t: 'sys', text: '只能在等待期或阵亡等待重生时转职（存活时可在暂停面板改名 / 预约换队）' }); return; }
      if (p.role === rid) { room.send(p, { t: 'reroll', role: rid }); return; }
      p.role = rid;
      room.saveSeat(p);
      room.broadcast({ t: 'roster', players: room.roster() });
      room.broadcast({ t: 'sys', text: `🎖 ${p.name} 转职为 ${ROLE_NAMES[rid]}` });
      room.send(p, { t: 'reroll', role: rid });
      break;
    }
    case 'balance': {
      const now = Date.now();
      if (now - (p.lastBalanceAsk || 0) < 8000) { room.send(p, { t: 'sys', text: '平衡请求太频繁，请 8 秒后再试' }); return; }
      p.lastBalanceAsk = now;
      const moved = room.autoBalance();
      if (!moved.length) room.send(p, { t: 'sys', text: '当前两队人数已均衡（差 <2），或人数多的一方都是手动选边的玩家（只有「自动」玩家参与平衡）' });
      break;
    }
    // ══════════ v2.3：门禁门（客户端刷卡成功后上报，服务器校验位置并广播给全房间）══════════
    case 'door': {
      const id = String(msg.id || '');
      if (!/^[a-z0-9_]{3,20}$/.test(id)) return;
      if (room.doors.has(id)) return;
      const DOORS = { door_armory: { x: 260, z: 42 } };       // 已知门禁门坐标（军械库 · 金库）
      const d = DOORS[id]; if (!d) return;
      if (Math.hypot(p.pos.x - d.x, p.pos.z - d.z) > 6) return;
      if (!p.alive) return;
      room.doors.add(id);
      room.broadcast({ t: 'door', id, by: p.name });
      console.log(`[room ${room.id}] ${p.name} 刷开了 ${id}`);
      break;
    }
    // ══════════ v2.3：死亡掉落盒（死者客户端上报背包 → 服务器生成盒子并广播；摸完才消失）══════════
    case 'boxDrop': {
      if (p.alive || room.phase === 'waiting') return;
      if (room.boxes.size >= BOX_LIMIT) return;
      const items = sanitizeItems(msg.items);
      if (!items.length) return;
      const x = num(msg.x, -346, 346), y = num(msg.y, -40, 140), z = num(msg.z, -346, 346);
      if (Math.hypot(x - p.pos.x, z - p.pos.z) > 8) return;      // 盒子必须掉在尸体附近
      if (Math.abs(y - (p.pos.y || 0)) > 6) return;              // v2.5：且必须在同一层（地下掉盒不能掉到地上）
      const id = 'db' + (room.nextBox++).toString(36) + newId().slice(0, 3);
      const box = { id, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), yaw: +num(msg.yaw, -7, 7).toFixed(2), items, owner: p.name, at: Date.now() };
      room.boxes.set(id, box);
      room.broadcast({ t: 'box', act: 'add', ...box });
      break;
    }
    case 'boxTake': {
      const id = String(msg.id || '');
      const box = room.boxes.get(id); if (!box) return;
      if (Math.hypot(p.pos.x - box.x, p.pos.z - box.z) > 4) return;     // 得站在盒子旁边才能摸
      if (Math.abs((p.pos.y || 0) - (box.y || 0)) > 3.5) return;         // v2.5：同一层（地上 / 地下不同层不能隔空摸盒）
      const item = String(msg.item || '').slice(0, 24);
      const n = Math.max(1, Math.min(99, Math.round(Number(msg.n) || 0)));
      const it = box.items.find(x => x.id === item);
      if (it) {
        it.n -= Math.min(n, it.n);
        if (it.n <= 0) box.items.splice(box.items.indexOf(it), 1);
      }
      const gone = box.items.length === 0;
      if (gone) room.boxes.delete(id);
      room.broadcast({ t: 'box', act: 'take', id, by: p.id, byName: p.name, taken: item, n, items: box.items.slice(), gone });
      break;
    }
    // ══════════ v2.3：共享容器物资（全服统一 —— 同一容器全房间看到同一份清单，拿一件少一件）══════════
    case 'lootState': {
      const cid = String(msg.cid || '');
      if (!/^[A-Za-z0-9_\-]{2,28}$/.test(cid)) return;
      const ep = Math.max(0, Math.min(9999, msg.ep | 0));
      const items = sanitizeItems(msg.items);
      const cur = room.loot.get(cid);
      const nowL = Date.now();
      if (cur) {
        const resync = () => room.send(p, { t: 'lootState', cid, items: cur.items, ep: cur.ep, ts: cur.t });   // v2.3：拒绝时把权威状态回发给请求者（客户端 onNetLoot 自动纠正）
        if (ep < cur.ep) { resync(); return; }
        if (ep === cur.ep) {
          if (cur.items.length === 0 && items.length > 0) { resync(); return; }   // 同一轮：已空不能凭空再出现
          const oldN = cur.items.reduce((a, b) => a + b.n, 0), newN = items.reduce((a, b) => a + b.n, 0);
          if (newN > oldN) { resync(); return; }                                  // 同一轮：只能越拿越少
          if (items.some(it => { const o = cur.items.find(x => x.id === it.id); return !o || it.n > o.n; })) { resync(); return; }
        } else { resync(); return; }      // v2.3：同一局内 ep 只能不变（拿一件少一件）；物资只在新一局开始（服务器清空 room.loot）后从 ep 0 重新开始
      } else if (ep !== 0) return;
      if (!cur && room.loot.size >= 600) room.loot.delete(room.loot.keys().next().value);
      const rec = { items, ep, t: nowL };
      room.loot.set(cid, rec);
      room.broadcast({ t: 'lootState', cid, items, ep, ts: rec.t }, p.id);      // 注意：时间戳字段叫 ts（t 是消息类型）
      break;
    }
    // ══════════ v3.2：P2P 能力标记 + WebRTC 房间信令中转 ══════════
    case 'p2p': {
      const on = !!msg.on;
      if (p.p2p !== on) { p.p2p = on; room.broadcast({ t: 'roster', players: room.roster() }); }
      break;
    }
    case 'rtc': {
      // P2P 信令：把 offer / answer / ICE candidate「用房间当信令聊天室」定向转给同房间的目标玩家
      // v4.24：目标已不在房间 → 立刻回一条 gone，让发起方马上清理该对等端（不再干等 12 秒超时）
      const to = String(msg.to || '').slice(0, 40);
      const tgt = room.players.get(to);
      const kind = String(msg.kind || '');
      if (!to || tgt === p) return;
      const sid = String(msg.sid || '').slice(0, 40);
      if (!tgt || tgt.spec) { room.send(p, { t: 'rtc', from: to, kind: 'gone', sid, data: null }); return; }
      const nowR = Date.now();
      if (!p.rtcAt || nowR - p.rtcAt.t > 1000) p.rtcAt = { t: nowR, n: 0 };
      if (++p.rtcAt.n > 400) return;                        // 信令限频：每玩家每秒最多 400 条（v4.24：STUN 候选较多时也够用）
      if (kind !== 'offer' && kind !== 'answer' && kind !== 'ice' && kind !== 'bye') return;
      room.send(tgt, { t: 'rtc', from: p.id, fromName: p.name, kind, sid, data: msg.data });
      break;
    }
    case 'ping': {
      room.send(p, { t: 'pong', c: msg.c, s: Date.now(), r: room.round, tick: room.tick });
      break;
    }
    // ══════════ v4.70：房主切换房间地图（等待期 / 结算期；校验房主 + 回合状态，广播 roommap 让全员自动切图重连）══════════
    case 'setmap': {
      const r = room.changeMap(p, String(msg.map || ''));
      if (!r.ok) room.send(p, { t: 'sys', text: `🗺 无法切换地图：${r.why}` });
      break;
    }
    case 'leave': {
      ws.close();
      break;
    }
  }
}

function onClose(ws) {
  if (!ws.playerId || !ws.roomId) return;
  const room = rooms.get(ws.roomId);
  if (!room) return;
  const p = room.players.get(ws.playerId);
  if (p && p.ws === ws) {   // v3.2：必须确认这条连接仍是该玩家的当前连接（同 IP 顶号时新连接复用同一个玩家 id，旧连接关闭不能误删新玩家）
    if (p.spec) {           // v3.3：观战者离开 —— 不动席位 / 不广播 roster
      room.players.delete(p.id);
      room.broadcast({ t: 'sys', text: `👁 观战者 ${p.name} 离开了（当前 ${room.specCount()} 人观战）` });
      console.log(`[room ${room.id}] 👁 观战者 ${p.name} 离开（观战 ${room.specCount()} 人 · 场上 ${room.humanCount()} 人）`);
      if (room.players.size === 0) { room.holdUntil = Date.now() + ROOM_HOLD_MS; console.log(`[room ${room.id}] 无人在线：房间保留 ${Math.round(ROOM_HOLD_MS / 1000)}s 等待续接`); }
      else if (room.phase === 'live') room.tickRoom(0);
      roomsChanged();
      return;
    }
    room.saveSeat(p);                                  // v3.2：先存席位（命数 / 金钱 / 击杀 / 队伍 / 职业），同局重进按它续接
    room.players.delete(p.id);
    room.releaseVehicles(p.id);                        // v1.8：释放他正开着的载具
    if (room.phase !== 'waiting' && (p.lives | 0) > 0 && IP_SEAT_RESUME && p.ip) {
      room.broadcast({ t: 'sys', text: `${p.name} 离开了房间（席位保留 ${SEAT_TTL}s：第 ${room.round} 局 · 剩余 ${p.lives} 条命，重进按原命数继续）` });
    } else {
      room.broadcast({ t: 'sys', text: `${p.name} 离开了房间` });
    }
    room.broadcast({ t: 'roster', players: room.roster() });
    console.log(`[room ${room.id}] - ${p.name} 剩余 ${room.players.size} 人（席位保留 ${p.lives} 命）`);
    if (room.players.size === 0) {
      // v4.24：最后一名玩家离开 / 掉线 —— 房间不立刻销毁，保留 ROOM_HOLD_MS 等席位续接（期间进度冻结）
      room.holdUntil = Date.now() + ROOM_HOLD_MS;
      console.log(`[room ${room.id}] 无人在线：房间保留 ${Math.round(ROOM_HOLD_MS / 1000)}s 等待席位续接（第 ${room.round} 局 · ${room.phase}）`);
    } else if (room.phase === 'live') {
      room.tickRoom(0);   // 立即重新判定回合胜负（v3.2：离线席位仍计入队伍命数，不会因为有人刷新 / 掉线就误判团灭）
    }
    roomsChanged();
  }
}

/* ---------------------------------- 启动 ---------------------------------- */

const server = http.createServer((req, res) => {
  let u;
  try { u = new URL(req.url, 'http://localhost'); } catch (e) { res.writeHead(400); return res.end(); }

  if (u.pathname === '/api/info') {
    const body = JSON.stringify({ ips: lanIPs(), port: PORT, version: VERSION, platform: process.platform, arch: process.arch, broadcasts: lanBroadcasts(),
      lan: { nodeId: NODE_ID, name: NODE_NAME, udpPort: lan.udpPort, discovery: !!lan.sock },
      feature: { p2p: true, rtc: true, p2pVer: 2, seatResume: IP_SEAT_RESUME, seatTtl: SEAT_TTL, roomMove: ROOM_MOVE_ENABLED, spec: true, lanDiscovery: true, snapHz: 10, hbMs: HEARTBEAT_MS },
      rooms: [...rooms.values()].map(r => ({ id: r.id, players: r.humanCount(), specs: r.specCount(), phase: r.phase, round: r.round, mode: r.mode || 'classic', map: r.map || 'neon', seats: r.seats.size, names: [...r.players.values()].filter(x => !x.spec).map(p => p.name) })), time: Date.now() });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(body);
  }
  // v3.3：局域网联机平台 —— 本机节点 + 发现到的其他电脑（含房间列表与 ping 毫秒）
  if (u.pathname === '/api/lan') {
    const body = JSON.stringify({ ok: true, version: VERSION, platform: process.platform, arch: process.arch, self: lan.self(), nodes: lan.list(), udpPort: lan.udpPort, broadcasts: lanBroadcasts(), time: Date.now() });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(body);
  }
  // v3.2：服务器改房间 HTTP 接口 —— GET /api/move?from=<源房间，可省>=&name=<玩家名，可省=全部>=&to=<目标房间>
  if (u.pathname === '/api/move') {
    const from = (u.searchParams.get('from') || '').trim();
    const to = (u.searchParams.get('to') || u.searchParams.get('room') || '').trim();
    const who = (u.searchParams.get('name') || u.searchParams.get('id') || '').trim();
    const out = { ok: false, moved: [], roomMove: ROOM_MOVE_ENABLED };
    if (!to) { out.error = '缺少 to（目标房间）'; res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify(out)); }
    const cand = from ? [rooms.get(cleanRoomId(from))].filter(Boolean) : [...rooms.values()];
    for (const r of cand) {
      for (const pl of [...r.players.values()]) {
        if (who && pl.name !== who && pl.id !== who) continue;
        if (movePlayer(r, pl, to, '服务器')) out.moved.push({ name: pl.name, id: pl.id, from: r.id, to: cleanRoomId(to) });
      }
    }
    out.ok = out.moved.length > 0;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(out));
  }

  let p;
  try { p = decodeURIComponent(u.pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (p === '/') p = '/index.html';
  // 静态文件路径：v2.6 改成 path.relative 判定（Windows 下盘符大小写 / 反斜杠不会误判，也挡住 public2 这类同前缀目录越权）
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  const rel = path.relative(PUBLIC_DIR, file);
  if (rel.startsWith('..') || path.isAbsolute(rel)) { res.writeHead(403); return res.end('Forbidden'); }

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Content-Length': st.size,
    });
    fs.createReadStream(file).pipe(res);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
wss.on('connection', (ws, req) => {
  ws.isAlive = true; ws.missed = 0;
  ws.ip = normIp(req && req.socket ? req.socket.remoteAddress : '');   // v2.4：记录来源 IP（同 IP 一局只能进一次）
  ws.on('pong', () => { ws.isAlive = true; ws.missed = 0; });
  ws.on('message', (data) => onMessage(ws, data.toString()));
  ws.on('close', () => onClose(ws));
  ws.on('error', () => {});
});

// 每 50ms 驱动所有房间
let _lastHoldSweep = 0;
setInterval(() => {
  const dt = TICK_MS / 1000;
  const nowS = Date.now();
  for (const room of rooms.values()) room.tickRoom(dt);
  // v4.24：每秒清理一次超过保留期的空房间（席位也一并过期）
  if (nowS - _lastHoldSweep > 1000) {
    _lastHoldSweep = nowS;
    for (const [id, room] of [...rooms]) {
      if (room.players.size === 0 && room.holdUntil && nowS > room.holdUntil) {
        rooms.delete(id);
        console.log(`[room ${id}] 保留期结束，房间已关闭`);
        roomsChanged();
      }
    }
  }
}, TICK_MS);

// 心跳检测（清理僵尸连接）—— v4.24：15 秒一轮 → 5 秒一轮，连续 2 轮没回 pong 才判死（死连接最迟 10 秒清掉，比原来快 3 倍）
const HEARTBEAT_MS = 5000;
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.missed = (ws.missed || 0) + 1;
      if (ws.missed >= 2) { try { ws.terminate(); } catch (e) {} continue; }
    }
    ws.isAlive = false;
    try { ws.ping(); } catch (e) {}
  }
}, HEARTBEAT_MS);

server.listen(PORT, '0.0.0.0', () => {
  const ips = lanIPs();
  console.log('');
  console.log('  ╔══════════════════════════════════════════════════════╗');
  console.log(`  ║     CS3D · 局域网联机平台  已启动 (v${VERSION})           ║`);
  console.log('  ╚══════════════════════════════════════════════════════╝');
  console.log(`  本机访问:   http://localhost:${PORT}`);
  for (const ip of ips) console.log(`  局域网访问: http://${ip}:${PORT}   (同一 Wi-Fi 下的设备用这个)`);
  if (ips.length === 0) console.log('  （未检测到局域网 IP，请确认电脑已连接 Wi-Fi/网线）');
  console.log(`  平台：${process.platform} ${process.arch} · 节点运行时 ${process.versions.electron ? 'Electron ' + process.versions.electron : 'Node ' + process.version}`);
  try {
    const infos = lanInfos();
    if (infos.length) console.log('  网卡：' + infos.map((x) => `${x.address}${x.virtual ? '(虚拟)' : ''}${x.broadcast ? '→' + x.broadcast : ''}`).join('  '));
  } catch (e) {}
  console.log(`  房间：所有玩家进入同一个房间地址即可（默认 main，可自定义房间名）`);
  console.log(`  联机平台：节点「${NODE_NAME}」ID ${NODE_ID} · 每台电脑都装 CS3D 客户端 → 主菜单「局域网联机平台」自动发现并一键加入`);
  if (process.platform === 'win32') {
    console.log('  Windows 提示：首次启动若弹出「Windows 安全警报 / 防火墙」，请勾选「专用网络」并允许访问；');
    console.log('                漏点了可双击客户端目录里的「allow-firewall.bat」一键放行（TCP ' + PORT + ' / UDP 45654，需管理员）。');
  } else if (process.platform === 'linux') {
    console.log('  Linux 提示：若开启了 ufw / firewalld，请放行 TCP ' + PORT + ' 与 UDP 45654（可运行客户端目录里的 allow-firewall.sh）。');
  }
  try { lan.start(); } catch (e) { console.log('  [lan] 局域网发现启动失败（游戏不受影响）：' + e.message); }
  console.log('');
});
process.on('exit', () => { try { lan.stop(); } catch (e) {} });