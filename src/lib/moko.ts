import { MokoChar, MokoCategoryKey, Subject } from './types';
import { mokoCollection, mokoCollectionByName } from './moko-collection';

export { mokoCollection, mokoCollectionByName };

export const appName = process.env.NEXT_PUBLIC_APP_NAME || '程程学习工作台';

/**
 * 学科 → 对应萌可 key（用于每日打卡奖励）。
 * 注意：必须与剧情捕捉写入的图鉴 key 一致（col_01_*_render），
 * 否则「爱心/正正/唱唱」会同时存在 heartping 与 col_ 两个 key，导致收集数重复计数。
 * mokoChars 已合并 mokoCollection，故 col_ key 在显示/奖状处也能正确解析。
 */
export const subjectMokoKey: Record<Subject, string> = {
  语文: 'col_01_爱心萌可_render',
  数学: 'col_01_正正萌可_render',
  英语: 'col_01_唱唱萌可_render',
};

export const subjects: { key: Subject; label: string; color: string; img: string; desc: string }[] =
  [
    {
      key: '语文',
      label: '语文城堡',
      color: 'bg-moko-pink',
      img: '/moko/heartping.webp',
      desc: '爱心萌可陪你认字读诗',
    },
    {
      key: '数学',
      label: '数学星球',
      color: 'bg-moko-blue',
      img: '/moko/courageping.webp',
      desc: '正正萌可挑战加减法',
    },
    {
      key: '英语',
      label: '英语乐园',
      color: 'bg-moko-yellow',
      img: '/moko/singping.webp',
      desc: '唱唱萌可学字母单词',
    },
  ];

/**
 * 萌可图鉴（按系列分类，种类更丰富）
 * category 取值见 MokoCategoryKey：royal/key/jewel/sweetie/star/princess/guide/trouble
 */
export const MokoCategories: {
  key: MokoCategoryKey;
  label: string;
  emoji: string;
  color: string;
  desc: string;
}[] = [
  {
    key: 'royal',
    label: '皇室萌可',
    emoji: '',
    color: 'text-moko-rose',
    desc: '守护情感星球的皇室萌可',
  },
  {
    key: 'mo',
    label: '魔方萌可',
    emoji: '🧊',
    color: 'text-moko-cyan',
    desc: '第一、二季的魔方萌可与普通萌可',
  },
  {
    key: 'key',
    label: '钥匙萌可',
    emoji: '🔑',
    color: 'text-moko-violet',
    desc: '魔法钥匙季的钥匙萌可，能把钥匙变成物品',
  },
  {
    key: 'jewel',
    label: '闪亮宝石萌可',
    emoji: '💎',
    color: 'text-moko-purple',
    desc: '闪亮宝石季的宝石萌可',
  },
  {
    key: 'sweetie',
    label: '魔法甜心萌可',
    emoji: '🍬',
    color: 'text-moko-pink',
    desc: '魔法甜心季的甜品萌可',
  },
  {
    key: 'star',
    label: '闪耀流星萌可',
    emoji: '☄️',
    color: 'text-moko-cyan',
    desc: '闪耀流星季的星星萌可',
  },
  {
    key: 'princess',
    label: '闪亮公主萌可',
    emoji: '🌟',
    color: 'text-moko-gold',
    desc: '闪亮公主季的公主萌可',
  },
  {
    key: 'prince',
    label: '王子萌可',
    emoji: '🤴',
    color: 'text-moko-blue',
    desc: '守护王国的王子们',
  },
  {
    key: 'villain',
    label: '反派萌可',
    emoji: '😈',
    color: 'text-slate-500',
    desc: '搞怪的反派与神秘角色',
  },
  {
    key: 'legend',
    label: '传奇萌可',
    emoji: '🌟',
    color: 'text-moko-gold',
    desc: '传说中的特别萌可（如极光萌可、幸运萌可）',
  },
  {
    key: 'guide',
    label: '引导萌可',
    emoji: '🧭',
    color: 'text-moko-rose',
    desc: '情感星球的乐美公主，用萌可镜盒和萌可们并肩作战',
  },
  {
    key: 'trouble',
    label: '捣蛋萌可',
    emoji: '😈',
    color: 'text-slate-500',
    desc: '最爱搞恶作剧的小淘气，帮乐美把它们捉回去吧！',
  },
];

export const mokoChars: Record<string, MokoChar> = {
  // —— 皇室萌可（核心三科 + 伙伴）——
  heartping: {
    key: 'heartping',
    name: '爱心萌可',
    color: 'text-moko-rose',
    img: '/moko/heartping.webp',
    emoji: '💗',
    season: 'S1 魔方萌可',
    item: '爱心镜子',
    line: '啾~ 我是爱心萌可，爱心光波！',
    category: 'royal',
    subject: '语文',
  },
  courageping: {
    key: 'courageping',
    name: '正正萌可',
    color: 'text-moko-blue',
    img: '/moko/courageping.webp',
    emoji: '💪',
    season: 'S1 魔方萌可',
    item: '书本',
    line: '敬礼！我是正正萌可，帮你把错误改正！',
    category: 'royal',
    subject: '数学',
  },
  singping: {
    key: 'singping',
    name: '唱唱萌可',
    color: 'text-moko-yellow',
    img: '/moko/singping.webp',
    emoji: '🎵',
    season: 'S1 魔方萌可',
    item: '麦克风',
    line: '啦啦~ 我是唱唱萌可，唱唱跳跳最开心！',
    category: 'royal',
    subject: '英语',
  },
  curiousping: {
    key: 'curiousping',
    name: '好奇萌可',
    color: 'text-moko-cyan',
    emoji: '🔍',
    season: 'S1 魔方萌可',
    item: '放大镜',
    line: '好奇~ 我是好奇萌可，动脑筋探险！',
    category: 'mo',
  },
  happyping: {
    key: 'happyping',
    name: '笑笑萌可',
    color: 'text-moko-pink',
    emoji: '😄',
    season: 'S2 闪亮宝石',
    item: '欢乐喇叭',
    line: '咯咯~ 我是笑笑萌可，笑声震天响！',
    category: 'royal',
  },
  wisejingping: {
    key: 'wisejingping',
    name: '聪明萌可',
    color: 'text-moko-purple',
    emoji: '📘',
    season: 'S1 魔方萌可',
    item: '智慧书',
    line: '动动脑~ 我是聪明萌可，知识就是力量！',
    category: 'mo',
  },
  gentleping: {
    key: 'gentleping',
    name: '软软萌可',
    color: 'text-moko-mint',
    emoji: '🌸',
    season: 'S4 魔法甜心',
    item: '柔软羽毛',
    line: '软软~ 我是软软萌可，轻轻慢慢陪着你！',
    category: 'royal',
  },

  // —— 钥匙萌可 ——
  keyping: {
    key: 'keyping',
    name: '快快萌可',
    color: 'text-moko-violet',
    img: '/moko/keyping.webp',
    emoji: '🔑',
    season: 'S3 魔法钥匙',
    item: '魔法钥匙',
    line: '快快~ 我是快快萌可，带着魔法钥匙出发！',
    category: 'key',
    subject: '英语',
  },
  lockping: {
    key: 'lockping',
    name: '修理萌可',
    color: 'text-moko-violet',
    emoji: '🔧',
    season: 'S3 魔法钥匙',
    item: '修理工具箱',
    line: '修理~ 我是修理萌可，坏掉的锁交给我！',
    category: 'key',
  },
  boxping: {
    key: 'boxping',
    name: '发明萌可',
    color: 'text-moko-violet',
    emoji: '🎁',
    season: 'S3 魔法钥匙',
    item: '发明百宝箱',
    line: '发明~ 我是发明萌可，宝盒里装着新点子！',
    category: 'key',
  },

  // —— 闪亮宝石萌可 ——
  gemsping: {
    key: 'gemsping',
    name: '笔记萌可',
    color: 'text-moko-purple',
    img: '/moko/gemsping.webp',
    emoji: '📝',
    season: 'S2 闪亮宝石',
    item: '笔记宝石',
    line: '笔记~ 我是笔记萌可，把知识记下来！',
    category: 'jewel',
    subject: '数学',
  },
  auroraping: {
    key: 'auroraping',
    name: '极光萌可',
    color: 'text-moko-cyan',
    img: '/moko/auroraping.webp',
    emoji: '🌌',
    season: 'S5 闪耀流星',
    item: '流星弓箭',
    line: '极光~ 我是极光萌可，绚丽登场角度正！',
    category: 'legend',
    subject: '数学',
  },
  diamondping: {
    key: 'diamondping',
    name: '雕刻萌可',
    color: 'text-moko-cyan',
    emoji: '💠',
    season: 'S2 闪亮宝石',
    item: '雕刻宝石',
    line: '雕刻~ 我是雕刻萌可，把宝石雕得亮晶晶！',
    category: 'jewel',
  },
  rubyping: {
    key: 'rubyping',
    name: '暖暖萌可',
    color: 'text-moko-rose',
    emoji: '❤️',
    season: 'S2 闪亮宝石',
    item: '暖暖宝石',
    line: '暖暖~ 我是暖暖萌可，宝石暖暖发光！',
    category: 'jewel',
  },

  // —— 魔法甜心萌可 ——
  sweetsping: {
    key: 'sweetsping',
    name: '布丁萌可',
    color: 'text-moko-pink',
    img: '/moko/sweetsping.webp',
    emoji: '🍮',
    season: 'S4 魔法甜心',
    item: '布丁',
    line: '布丁~ 我是布丁萌可，甜甜软软学单词！',
    category: 'sweetie',
    subject: '英语',
  },
  cottonping: {
    key: 'cottonping',
    name: '棉花糖萌可',
    color: 'text-moko-pink',
    emoji: '🍭',
    season: 'S4 魔法甜心',
    item: '棉花糖',
    line: '棉花糖~ 我是棉花糖萌可，软软甜甜营养！',
    category: 'sweetie',
  },
  chocoping: {
    key: 'chocoping',
    name: '巧克力萌可',
    color: 'text-moko-yellow',
    emoji: '🍫',
    season: 'S4 魔法甜心',
    item: '巧克力',
    line: '巧克力~ 我是巧克力萌可，苦中带甜最好吃！',
    category: 'sweetie',
  },
  cakeping: {
    key: 'cakeping',
    name: '蛋糕妹妹萌可',
    color: 'text-moko-rose',
    emoji: '🍰',
    season: 'S4 魔法甜心',
    item: '草莓蛋糕',
    line: '蛋糕~ 我是蛋糕妹妹萌可，生日快乐草莓香！',
    category: 'sweetie',
  },

  // —— 闪耀流星萌可 ——
  meteorping: {
    key: 'meteorping',
    name: '呼啦萌可',
    color: 'text-moko-cyan',
    emoji: '☄️',
    season: 'S5 闪耀流星',
    item: '呼啦流星灯',
    line: '呼啦~ 我是呼啦萌可，许愿流星灯！',
    category: 'star',
  },
  starping: {
    key: 'starping',
    name: '星光萌可',
    color: 'text-moko-gold',
    emoji: '⭐',
    season: 'S5 闪耀流星',
    item: '小星星',
    line: '星光~ 我是星光萌可，一闪一闪亮晶晶！',
    category: 'star',
  },
  cometping: {
    key: 'cometping',
    name: '缤缤萌可',
    color: 'text-moko-violet',
    emoji: '🌠',
    season: 'S5 闪耀流星',
    item: '缤缤扫把',
    line: '缤缤~ 我是缤缤萌可，把夜空点亮！',
    category: 'star',
  },

  // —— 闪亮公主萌可 ——
  moonping: {
    key: 'moonping',
    name: '月光萌可',
    color: 'text-moko-violet',
    img: '/moko/moonping.webp',
    emoji: '🌙',
    season: 'S5 闪耀流星',
    item: '月光皇冠',
    line: '月光~ 我是月光萌可，月光下数到一百！',
    category: 'royal',
    subject: '数学',
  },
  hopeping: {
    key: 'hopeping',
    name: '盼盼萌可',
    color: 'text-moko-mint',
    img: '/moko/hopeping.webp',
    emoji: '🍀',
    season: 'S1 魔方萌可',
    item: '四叶草浇水壶',
    line: '锵锵~ 我是盼盼萌可，带着希望向前走！',
    category: 'royal',
    subject: '语文',
  },
  princeping: {
    key: 'princeping',
    name: '王子萌可',
    color: 'text-moko-blue',
    emoji: '🤴',
    season: 'S5 闪耀流星',
    item: '黄金剑',
    line: '我是王子萌可，我来守护大家！',
    category: 'prince',
  },
  princessping: {
    key: 'princessping',
    name: '公主萌可',
    color: 'text-moko-rose',
    emoji: '👸',
    season: 'S2 闪亮宝石',
    item: '公主裙',
    line: '公主~ 我是公主萌可，今天也是小公主！',
    category: 'jewel',
  },

  // —— 引导萌可 ——
  lemei: {
    key: 'lemei',
    name: '乐美公主',
    color: 'text-moko-rose',
    img: '/moko/lemei.webp',
    emoji: '👑',
    season: '全季',
    item: '萌可镜盒',
    line: '一起用萌可镜盒捕捉萌可吧！',
    category: 'guide',
  },

  // —— 捣蛋萌可：未完成打卡时溜进城堡捣乱 ——
  // 图片修复：原 transform_*.jpg 是「其他萌可变身」的错图，已改为各自真实角色图
  naonao: {
    key: 'naonao',
    name: '闹闹萌可',
    color: 'text-slate-500',
    img: '/moko/collection/09_%E5%8F%8D%E6%B4%BE%E5%8F%8A%E5%85%B6%E4%BB%96/%E9%97%B9%E9%97%B9%E8%90%8C%E5%8F%AF_render.webp',
    emoji: '🤪',
    season: '捣蛋萌可',
    item: '吵闹喇叭',
    line: '闹闹~ 我是闹闹萌可，恶作剧大王！',
    category: 'trouble',
  },
  mihu: {
    key: 'mihu',
    name: '迷糊萌可',
    color: 'text-slate-500',
    img: '/moko/collection/02_%E9%AD%94%E6%96%B9%E8%90%8C%E5%8F%AF_%E7%AC%AC%E4%B8%80%E4%BA%8C%E5%AD%A3/%E8%BF%B7%E7%B3%8A%E8%90%8C%E5%8F%AF_render.webp',
    emoji: '😵',
    season: '捣蛋萌可',
    item: '迷糊口袋',
    line: '迷糊~ 我是迷糊萌可，币币去哪啦！',
    category: 'trouble',
  },
  lulu: {
    key: 'lulu',
    name: '噜噜萌可',
    color: 'text-slate-500',
    img: '',
    emoji: '🫧',
    season: '捣蛋萌可',
    item: '噜噜泡泡',
    line: '噜噜~ 我是噜噜萌可，泡泡溜走啦！',
    category: 'trouble',
  },
  taopiping: {
    key: 'taopiping',
    name: '淘气萌可',
    color: 'text-slate-500',
    img: '/moko/collection/02_%E9%AD%94%E6%96%B9%E8%90%8C%E5%8F%AF_%E7%AC%AC%E4%B8%80%E4%BA%8C%E5%AD%A3/%E6%B7%98%E6%B0%94%E8%90%8C%E5%8F%AF_render.webp',
    emoji: '😈',
    season: '捣蛋萌可',
    item: '捣蛋锤',
    line: '淘气~ 我是淘气萌可，捣蛋锤挥舞！',
    category: 'trouble',
  },
};

// 把核心萌可的图片重映射到真实图片集（同名首图更清晰、风格统一）
for (const k of Object.keys(mokoChars)) {
  const hit = mokoCollectionByName[mokoChars[k].name];
  if (hit?.img) mokoChars[k] = { ...mokoChars[k], img: hit.img };
}

// 乐美公主保持原来的头像照（/moko/lemei.webp），不接入全身图「乐美萌可_render.webp」，
// 否则在孩子端/奖状/登录页里会显示成腿而不是头。

// 并入真实图片集（157 张，key 以 col_ 前缀），图鉴/奖状均可直接使用
for (const c of mokoCollection) mokoChars[c.key] = c;

/**
 * 捣蛋萌可池（结算时随机挑选出场捣乱）。
 * 用 taopiping（淘气萌可）替代 lulu（噜噜萌可，无真实角色图）——
 * 保证出场角色都有匹配图片，不再出现「图不对名」的错图。
 */
export const troubleMokoKeys = ['naonao', 'mihu', 'taopiping'];

export const games: {
  id: string;
  title: string;
  mokoKey: string;
  subject: string;
  desc: string;
  /** 萌可委托：开局前的剧情引子（把玩法包进萌可故事里） */
  mission: string;
  difficulty: string;
  levels: { name: string; tag: string }[];
}[] = [
  {
    id: 'hanzi-signshop',
    title: '识字招牌铺',
    mokoKey: 'hopeping',
    subject: '语文',
    desc: 'Game-Anything 风格经营小游戏：看订单、拼偏旁、刷墨挂牌，把形声字挂满整条街',
    mission:
      '星光集市要开张啦！帮好奇萌可守住识字招牌铺：左边找管意思的偏旁，右边找管读音的部件，刷墨挂牌，别让灯笼熄灭哦。',
    difficulty: '3 档经营',
    levels: [
      { name: '学徒', tag: '6 块招牌 · 4 盏灯笼' },
      { name: '伙计', tag: '8 块招牌 · 4 盏灯笼' },
      { name: '掌柜', tag: '10 块招牌 · 3 盏灯笼' },
    ],
  },
  {
    id: 'money-shop',
    title: '算术便利店',
    mokoKey: 'diamondping',
    subject: '数学',
    desc: 'Game-Anything 风格经营小游戏：顾客递来纸币，从钱箱取 1 元 / 5 角 / 1 角 硬币凑出找零',
    mission:
      '街角的算术便利店今天归你收银！看小票算该找多少钱，从钱箱取硬币放进钱盘；找错了要掉一颗好评，好评掉光就打烊啦。',
    difficulty: '3 档经营',
    levels: [
      { name: '学徒', tag: '3 单 · 4 颗好评 · 随便找' },
      { name: '店员', tag: '4 单 · 4 颗好评 · 最多多一枚' },
      { name: '店长', tag: '5 单 · 3 颗好评 · 必须最省硬币' },
    ],
  },
  {
    id: 'clock-shop',
    title: '钟表维修铺',
    mokoKey: 'keyping',
    subject: '数学',
    desc: 'Game-Anything 风格经营小游戏：顾客报出时间，把时针分针拨到位再交活儿',
    mission:
      '街角的钟表铺今天归你掌灯！听顾客报时间，按住表盘上的指针拨到位置上，两根都对才能交活儿；拨错了要少一次修好的机会，修好机会用完就打烊啦。',
    difficulty: '3 档经营',
    levels: [
      { name: '学徒', tag: '3 块钟 · 4 颗修好 · 整点与半点' },
      { name: '伙计', tag: '4 块钟 · 4 颗修好 · 加一刻三刻' },
      { name: '店长', tag: '5 块钟 · 3 颗修好 · 五分钟一格' },
    ],
  },
  {
    id: 'sudoku-isle',
    title: '数独小岛',
    mokoKey: 'curiousping',
    subject: '数学',
    desc: 'Game-Anything 风格推理小游戏：海潮冲乱了一座 4×4 / 6×6 的岛，按「每行每列每宫不重复」把数字一格一格钉回去',
    mission:
      '这座岛的方格被海潮冲散了！每一行、每一列、每一宫都要凑齐 1–4（店长是 1–6），而且不能重复。先找只剩一个数字的行、列或宫，一格一格钉回去；放错一次就少一次潮汐。',
    difficulty: '3 档推理',
    levels: [
      { name: '学徒', tag: '4×4 · 8 格提示' },
      { name: '伙计', tag: '4×4 · 6 格提示' },
      { name: '店长', tag: '6×6 · 18 格提示' },
    ],
  },
  {
    id: 'production-chain',
    title: '十进制装桶厂',
    mokoKey: 'cometping',
    subject: '数学',
    desc: 'Game-Anything 风格工厂小游戏：用个/十/百/千四条传送带，把订单数正好装进桶里',
    mission:
      '今天上班：每张订单都要一定数量的货，只有位值对得上的传送带才送对分量。桶最多装 9 个，送多了会溢缸、桶满了会卡带，都会少一次工头提醒。',
    difficulty: '3 档调度',
    levels: [
      { name: '学徒', tag: '2 位小订单 · 8 单' },
      { name: '伙计', tag: '3 位订单 · 10 单' },
      { name: '店长', tag: '4 位订单 · 12 单' },
    ],
  },
  {
    id: 'decimal-chain',
    title: '小数装桶厂',
    mokoKey: 'cometping',
    subject: '数学',
    desc: 'Game-Anything 风格工厂小游戏：用 0.001/0.01/0.1/1 四条传送带，把小数订单正好装进桶里',
    mission:
      '小桶厂接的都是零碎订单：0.05 桶、3.45 桶，只有位值对得上的传送带才送对分量。桶最多装 9 个，送多了会溢缸、桶满了会卡带，都会少一次工头提醒。',
    difficulty: '3 档调度',
    levels: [
      { name: '学徒', tag: '两位小数 · 8 单' },
      { name: '伙计', tag: '三位小数 · 10 单' },
      { name: '店长', tag: '1 到 9.999 · 12 单' },
    ],
  },
  {
    id: 'equation-detective',
    title: '算式侦探',
    mokoKey: 'wisejingping',
    subject: '数学',
    desc: 'Game-Anything 风格查案小游戏：一页作业里有且只有一行算错，圈出第一处错行',
    mission:
      '侦探社今天只接一种案子：一串多步算式里有一行算错了，后面几行都照着错的结果往下算。逐行验算，圈出第一处错行；圈错了就少一次放大镜。',
    difficulty: '3 档查案',
    levels: [
      { name: '学徒', tag: '3 步加减 · 6 案' },
      { name: '伙计', tag: '4 步含乘法 · 8 案' },
      { name: '店长', tag: '5 步混合运算 · 10 案' },
    ],
  },
  {
    id: 'courtroom-reaction',
    title: '病句法庭',
    mokoKey: 'wisejingping',
    subject: '语文',
    desc: 'Game-Anything 风格法庭小游戏：先敲法槌判定句子通顺还是有毛病，再说出病因才算过堂',
    mission:
      '今天开庭：每一堂是一句同学写的句子，先判断它说得通还是有问题，判成有毛病还要说出病因才能过堂。判错或庭审超时就少一次法槌，法槌用光这一庭就休了。',
    difficulty: '3 档开庭',
    levels: [
      { name: '学徒', tag: '6 堂 · 4 次法槌' },
      { name: '伙计', tag: '8 堂 · 4 次法槌' },
      { name: '店长', tag: '10 堂 · 3 次法槌' },
    ],
  },
  {
    id: 'story-fork',
    title: '故事岔路',
    mokoKey: 'curiousping',
    subject: '语文',
    desc: 'Game-Anything 风格分支故事小游戏：跟着小侦探走一条巷子，每一步都要选出最靠得住的做法',
    mission:
      '巷口修伞铺的铜铃不见了：读一段场景，几个说法里只有一个靠得住，选对了故事才往下走。选偏了就折一次回看，回看用完，故事就停在那里。',
    difficulty: '3 档探案',
    levels: [
      { name: '学徒', tag: '10 处线索 · 3 次回看 · 2 个说法' },
      { name: '伙计', tag: '10 处线索 · 3 次回看 · 3 个说法' },
      { name: '掌柜', tag: '10 处线索 · 2 次回看 · 3 个说法' },
    ],
  },
  {
    id: 'idiom-duel',
    title: '成语对牌',
    mokoKey: 'wisejingping',
    subject: '语文',
    desc: 'Game-Anything 风格对牌小游戏：对手甩出缺一个字的成语，挑出能补全的那张牌压上去',
    mission:
      '深夜茶楼里，对手一张一张甩出缺了一个字的成语：从手里挑出能补全的那张压上去，这一局才算赢。压错就折一支笔墨，笔墨折光了这桌牌就打不下去。',
    difficulty: '3 档对局',
    levels: [
      { name: '学徒', tag: '8 局 · 4 支笔墨 · 4 张牌' },
      { name: '伙计', tag: '10 局 · 4 支笔墨 · 5 张牌' },
      { name: '掌柜', tag: '12 局 · 3 支笔墨 · 6 张牌' },
    ],
  },
  {
    id: 'beat-math',
    title: '节拍算数',
    mokoKey: 'cometping',
    subject: '数学',
    desc: 'Game-Anything 风格节拍小游戏：跟着拍子一道一道口算，敲出答案的个位，踩空一拍就少一次机会',
    mission:
      '夜场鼓手今晚只留一支曲子：每一拍落下来就是一道口算，算出答案再敲出它的个位。敲偏或者发呆踩空都少一次机会，机会用完鼓就停了。',
    difficulty: '3 档节拍',
    levels: [
      { name: '学徒', tag: '8 拍 · 3 次踩空 · 20 以内' },
      { name: '伙计', tag: '10 拍 · 3 次踩空 · 100 以内与乘法表' },
      { name: '店长', tag: '12 拍 · 2 次踩空 · 两位数乘除' },
    ],
  },
  {
    id: 'castle-defense',
    title: '口算守城',
    mokoKey: 'courageping',
    subject: '数学',
    desc: 'Game-Anything 风格守城小游戏：怪物一波波冲向城门，算对题面、点对炮位才能把它轰回去',
    mission:
      '夜里城墙只剩几段，怪物一波一波往城门走：每一波身上挂着一道口算题，算出来点对的炮位就能把它轰回去。算错一次就撞破一段城墙，城墙全破就守不住了。',
    difficulty: '3 档守城',
    levels: [
      { name: '学徒', tag: '8 波 · 4 段城墙 · 20 以内加减' },
      { name: '伙计', tag: '10 波 · 3 段城墙 · 100 以内加减与乘法表' },
      { name: '店长', tag: '12 波 · 3 段城墙 · 两位数乘一位' },
    ],
  },
  {
    id: 'typo-detective',
    title: '错别字侦探',
    mokoKey: 'wisejingping',
    subject: '语文',
    desc: 'Game-Anything 风格查案小游戏：先在作业里圈出错别字，再从四块候选字牌里挑出正确写法结案',
    mission:
      '侦探社今天接了案子：每一份作业里都藏着一个错别字。先用放大镜在句子里把它圈出来，再从候选字牌里挑出正确的写法；圈错或挑错就少一次放大镜，机会用完案子就断了。',
    difficulty: '3 档查案',
    levels: [
      { name: '学徒', tag: '6 案 · 4 次放大镜' },
      { name: '伙计', tag: '8 案 · 4 次放大镜' },
      { name: '店长', tag: '10 案 · 3 次放大镜' },
    ],
  },
  {
    id: 'word-bake',
    title: '单词烘焙房',
    mokoKey: 'singping',
    subject: '英语',
    desc: 'Game-Anything 风格烘焙小游戏：听一听顾客点的单词，从字母架上取字母卡排进烤盘，排满才送进烤箱',
    mission:
      '街角烘焙房今天交给你！顾客要一块写着某个单词的蛋糕：先点喇叭听清楚，再从字母架上把字母按顺序取下来排进烤盘。放错一块就烤糊一次，烤糊用完就收摊。',
    difficulty: '3 档经营',
    levels: [
      { name: '学徒', tag: '3 个单词 · 3 次烤糊 · 6 块字母卡' },
      { name: '伙计', tag: '4 个单词 · 3 次烤糊 · 8 块字母卡' },
      { name: '店长', tag: '5 个单词 · 2 次烤糊 · 10 块字母卡' },
    ],
  },
  {
    id: 'measure-post',
    title: '量词快递站',
    mokoKey: 'curiousping',
    subject: '语文',
    desc: 'Game-Anything 风格量词邮局：看包裹上的名词，从邮戳架上挑一枚对的量词邮戳盖上去，盖错掉一枚邮戳',
    mission:
      '街角快递驿站今天交给你！每件包裹上贴着一个名词：一只小狗、一条小鱼、一朵鲜花……读一读它的名字，再从邮戳架上挑一枚对的量词邮戳盖上去（点一下，或者拖到包裹上）。盖错了就少一枚邮戳，同一件包裹可以再盖；全部寄完还能拿到剩余邮戳的奖励。',
    difficulty: '3 档经营',
    levels: [
      { name: '学徒', tag: '6 件包裹 · 3 枚邮戳 · 4 选 1' },
      { name: '伙计', tag: '8 件包裹 · 3 枚邮戳 · 4 选 1' },
      { name: '店长', tag: '10 件包裹 · 2 枚邮戳 · 5 选 1' },
    ],
  },
  {
    id: 'xiangqi-daily',
    title: '象棋每日一题',
    mokoKey: 'wisejingping',
    subject: '专注',
    desc: 'Game-Anything 风格每日一题：每天一道杀法题，走错不扣分，自己想出来满分 30',
    mission:
      '今天这盘棋交给你：看清黑将躲在哪，先点自己的子，再点落点。走错也没关系——棋不会动，分也不会少；实在想不出来可以开提示或看答案，只是拿到的分会少一点。',
    difficulty: '每日一题',
    levels: [{ name: '今日', tag: '1 道杀法题 · 走错不扣分' }],
  },
  {
    id: 'sentence-train',
    title: '句子小火车',
    mokoKey: 'singping',
    subject: '英语',
    desc: 'Game-Anything 风格语序小游戏：看中文提示，把词卡按英语语序挂上车厢，挂错废一张车票，挂满整列才发车',
    mission:
      '车站今天交给你！每列火车要说出一个句子：先看中文和图，点喇叭听一听，再从词卡架上把词按英语语序挂上车厢。挂错一节就废一张车票，整列重挂；车票用完就收车。',
    difficulty: '3 档运营',
    levels: [
      { name: '学徒', tag: '3 列短句 · 3 张车票 · 3 张干扰词卡' },
      { name: '巧匠', tag: '4 列句子 · 3 张车票 · 4 张干扰词卡' },
      { name: '大师', tag: '5 列长句 · 2 张车票 · 5 张干扰词卡' },
    ],
  },
  {
    id: 'parcel-sort',
    title: '包裹分拣站',
    mokoKey: 'cometping',
    subject: '专注',
    desc: 'Game-Anything 风格物流小游戏：先一件件扫传送带，再改成先分类一次发车，两段步数摆在一起看',
    mission:
      '分拣站今天归你管！第一段用「一个个找」逐件扫描传送带，第二段改成「先分类」：把包裹分进吃的、读的、玩的三个货箱，装满就发车。胶带贴错就少一卷，用完就收摊。',
    difficulty: '3 档经营',
    levels: [
      { name: '学徒', tag: '6 件包裹 · 4 卷胶带' },
      { name: '伙计', tag: '8 件包裹 · 4 卷胶带' },
      { name: '站长', tag: '10 件包裹 · 3 卷胶带' },
    ],
  },
  {
    id: 'stroke-line',
    title: '笔画装配线',
    mokoKey: 'curiousping',
    subject: '语文',
    desc: 'Game-Anything 风格经营小游戏：字牌工坊接到订单，从零件箱按笔顺把笔画装进纸格',
    mission:
      '字牌工坊今天归你开张！看顾客的订单，从零件箱里取下一笔装进纸格；装错一笔要拆掉重来，墨水掉光就收摊。先把口诀记牢：先横后竖、先撇后捺、从上到下、从左到右。',
    difficulty: '3 档经营',
    levels: [
      { name: '学徒', tag: '3 块字牌 · 4 格墨水 · 独体字' },
      { name: '伙计', tag: '4 块字牌 · 4 格墨水 · 左右结构' },
      { name: '店长', tag: '5 块字牌 · 3 格墨水 · 多笔画字' },
    ],
  },
  {
    id: 'pinyin-eliminate',
    title: '拼音消消乐',
    mokoKey: 'heartping',
    subject: '语文',
    desc: '翻翻乐牌桌：翻开两张牌，把读音相同的音节配成一对，配错耗电，连对更值钱',
    mission: '捣蛋萌可把拼音卡片撒了一地！翻开两张一样的卡片，帮爱心萌可把拼音一对对收回来。',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '6 对 · 基础拼音' },
      { name: '进阶', tag: '8 对 · 常见拼音' },
      { name: '高手', tag: '10 对 · 易混拼音' },
    ],
  },
  {
    id: 'character-match',
    title: '识字配对',
    mokoKey: 'curiousping',
    subject: '语文',
    desc: '翻牌记忆：汉字和它的图画配成一对，配错翻回去，配完按剩余时间加分',
    mission:
      '好奇萌可的识字卡被施了隐身魔法。记住每张牌的位置，把汉字和图画配成一对，魔法就解开啦！',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '6 对 · 12 张牌' },
      { name: '进阶', tag: '8 对 · 16 张牌' },
      { name: '高手', tag: '10 对 · 20 张牌' },
    ],
  },
  {
    id: 'math-challenge',
    title: '计算挑战',
    mokoKey: 'courageping',
    subject: '数学',
    desc: '数字传送带：接住送来的箱子凑出目标数，正好过关、超过爆电',
    mission:
      '正正萌可的星光列车要出发了！从传送带上挑数字箱装进车厢，正好凑出目标数才能发车，装多了会爆电哦。',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '凑 10 起 · 箱子 1~6' },
      { name: '进阶', tag: '凑 12 起 · 箱子 1~8' },
      { name: '高手', tag: '凑 14 起 · 箱子 1~9' },
    ],
  },
  {
    id: 'compare-balance',
    title: '大小比较天平',
    mokoKey: 'gemsping',
    subject: '数学',
    desc: '自己往秤上放宝石，把两边称得一样重这一秤才成交',
    mission:
      '宝石萌可的珠宝店开门啦！顾客要一秤两样的重量，把宝石补到轻的一盘，让天平真正水平才算成交。',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '差 1–2 颗 · 6 秤' },
      { name: '进阶', tag: '差 1–3 颗 · 8 秤' },
      { name: '高手', tag: '差 1–4 颗 · 10 秤' },
    ],
  },
  {
    id: 'word-match',
    title: '听音取词牌',
    mokoKey: 'keyping',
    subject: '英语',
    desc: '听一句英文，从词牌架上取下意思对的中文词牌挂到订单上',
    mission:
      '书铺的词牌架被翻乱了！听一句英文，把意思对的中文词牌挂到订单夹上——挂错一块就掉一次牌。',
    difficulty: '3 档经营',
    levels: [
      { name: '学徒', tag: '8 个词 · 4 块牌' },
      { name: '伙计', tag: '10 个词 · 5 块牌' },
      { name: '店长', tag: '12 个词 · 6 块牌' },
    ],
  },
  {
    id: 'letter-adventure',
    title: '字母冒险',
    mokoKey: 'singping',
    subject: '英语',
    desc: '字母转盘找出空缺的字母，答对回电，拼完按剩余秒数加分',
    mission:
      '唱唱萌可的字母歌唱到一半，糖果字母被风吹散了。按字母顺序把糖果收集起来，帮她把歌唱完吧！',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '大写字母' },
      { name: '进阶', tag: '小写字母' },
      { name: '高手', tag: '大小写混合' },
    ],
  },
  {
    id: 'angle-magic',
    title: '角度魔法',
    mokoKey: 'auroraping',
    subject: '数学',
    desc: '拨量角器指针瞄准靶角度发射流星箭：每箭差几度、得几分立刻回显，越准奖励越高',
    mission: '流星弓箭偏离了星轨！转动弓箭对准极光萌可报出的角度，把流星一颗颗送回家。',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '5 题 · 宽松' },
      { name: '进阶', tag: '7 题 · 中等' },
      { name: '高手', tag: '10 题 · 严格' },
    ],
  },
  {
    id: 'count-challenge',
    title: '数数挑战',
    mokoKey: 'moonping',
    subject: '数学',
    desc: '数星星或找规律填数，数对回电，答完立刻回显正确答案',
    mission: '月亮萌可要数清今晚的星星才能哄大家入睡。睁大眼睛，帮她一起数一数吧！',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '1~20 数数' },
      { name: '进阶', tag: '跳数练习' },
      { name: '高手', tag: '1~70 数数' },
    ],
  },
  {
    id: 'oral-master',
    title: '口算达人',
    mokoKey: 'courageping',
    subject: '数学',
    desc: '口算电站：60 秒敲答案并网，连对点亮五格能量灯，答错的题会再回来找你',
    mission: '60 秒口算冲刺！正正萌可在旁边计时，答错的口算题还会折回来再考你一次，准备好了吗？',
    difficulty: '3 档难度',
    levels: [
      { name: '入门', tag: '10 以内加法' },
      { name: '进阶', tag: '20 以内加减' },
      { name: '高手', tag: '50 以内 + 乘法口诀' },
    ],
  },
  {
    id: 'make-ten',
    title: '十格阵魔法屋',
    mokoKey: 'diamondping',
    subject: '数学',
    desc: '十格阵看还差几格，算完把拨号盘拨到答案：答对回电，答错立刻亮出正确答案',
    mission: '十格阵魔法屋的电量只够撑一会儿！用凑十、破十、进位、退位算出每道题，电耗光就结算啦。',
    difficulty: '5 关递进',
    levels: [
      { name: '入门', tag: '凑十法' },
      { name: '进阶', tag: '破十法' },
      { name: '高手', tag: '进位加法' },
      { name: '大师', tag: '退位减法' },
      { name: '传说', tag: '混合运算' },
    ],
  },
  {
    id: 'pinyin-spell',
    title: '拼音拼拼拼',
    mokoKey: 'heartping',
    subject: '语文',
    desc: '挑声母和带调韵母积木拼出音节，拼对回电，答完报正确答案与例字',
    mission: '声母、韵母和声调帽子被吹散了！把它们拼回一个完整的音节，爱心萌可的拼音灯就会亮起来。',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '基础拼读' },
      { name: '进阶', tag: '易混韵母' },
      { name: '高手', tag: '快速拼读' },
    ],
  },
  {
    id: 'tone-detective',
    title: '声调烤炉',
    mokoKey: 'mihu',
    subject: '语文',
    desc: '听一个字，判断它是第几声，把面团放进对应火候的烤炉',
    mission: '街角声调面包房开张啦！听一听这个字是第几声，把面团放进对的烤炉——放错一次就烤糊一次。',
    difficulty: '3 档经营',
    levels: [
      { name: '学徒', tag: '8 个面包 · 3 次烤糊' },
      { name: '伙计', tag: '10 个面包 · 同音字' },
      { name: '店长', tag: '12 个面包 · 2 次烤糊' },
    ],
  },
  {
    id: 'word-chain',
    title: '词语接龙',
    mokoKey: 'wisejingping',
    subject: '语文',
    desc: '尾字挂钩挑字接龙，答对回电，接错立刻告诉你怎么接',
    mission:
      '聪明萌可出了一道词语接龙题：用上一个词的最后一个字开头，再接出一个新词，看看你能接多长！',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '常见词' },
      { name: '进阶', tag: '易混词' },
      { name: '高手', tag: '挑战词' },
    ],
  },
  {
    id: 'schulte',
    title: '舒尔特方格',
    mokoKey: 'cometping',
    subject: '专注',
    desc: '按 1→N 顺序点格，点错耗电，越快分越高',
    mission: '彗星萌可的星星信号乱了顺序！从 1 开始按顺序点下去，越快越准，星星就越亮。',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '3×3' },
      { name: '进阶', tag: '4×4' },
      { name: '高手', tag: '5×5' },
    ],
  },
  {
    id: 'spot-difference',
    title: '火眼金睛找不同',
    mokoKey: 'curiousping',
    subject: '专注',
    desc: '侦探社找不同：翻看两张现场照片，圈出唯一的破绽，圈错扣电量',
    mission: '好奇萌可把两幅图画混在了一起，左边和右边只有一处不一样。睁大眼睛，把它找出来圈住！',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '4×3 · 12 格' },
      { name: '进阶', tag: '5×4 · 20 格' },
      { name: '高手', tag: '6×5 · 30 格' },
    ],
  },
  {
    id: 'sound-memory',
    title: '听觉记忆大挑战',
    mokoKey: 'wisejingping',
    subject: '专注',
    desc: '听数字串按顺序复述，一关比一关长',
    mission: '数字小精灵排好队钻进聪明萌可的耳朵里啦！仔细听，再按顺序把它们点出来。',
    difficulty: '3 关递进',
    levels: [
      { name: '入门', tag: '3 位数字' },
      { name: '进阶', tag: '4 位数字' },
      { name: '高手', tag: '5 位数字' },
    ],
  },
  {
    id: 'number-hop',
    title: '数轴跳格子',
    mokoKey: 'moonping',
    subject: '数学',
    desc: 'Game-Anything 风格数轴小游戏：挑「往前跳几格」的卡片一路跳到站牌数字上，正好落到才进下一站，跳过头就掉河里',
    mission:
      '池塘边的荷叶跳台交给你！站牌上写着一个数字，青蛙要从 0 一路跳过去：挑卡片往前跳，正好落到站牌就进下一站；跳过头会掉河里，废一次跳数；跳数用完这一趟就结束了。',
    difficulty: '3 档跳法',
    levels: [
      { name: '学徒', tag: '3 站 · 4 跳 · 单步 ≤5' },
      { name: '巧匠', tag: '4 站 · 4 跳 · 单步 ≤9' },
      { name: '大师', tag: '5 站 · 3 跳 · 单步 ≤12' },
    ],
  },

  {
    id: 'radical-forge',
    title: '偏旁锻造铺',
    mokoKey: 'curiousping',
    subject: '语文',
    desc: 'Game-Anything 风格识字小游戏：招牌上是要打的字，从部件架上先取偏旁、再取右半，取错废一滴墨',
    mission:
      '铁匠铺今天交给你！招牌上写着要打的字，字坯却还缺两半：先从部件架上挑偏旁，再挑右半，两半合起来才成一个字。取错一块就废一滴墨，字坯要重打；墨用完就收工。',
    difficulty: '3 档锻造',
    levels: [
      { name: '学徒', tag: '3 个字 · 4 滴墨 · 4 张部件' },
      { name: '巧匠', tag: '4 个字 · 3 滴墨 · 5 张部件' },
      { name: '大师', tag: '5 个字 · 2 滴墨 · 6 张部件' },
    ],
  },

  {
    id: 'food-chain',
    title: '草原食物链',
    mokoKey: 'curiousping',
    subject: '科学',
    desc: 'Game-Anything 风格生态小游戏：提示卡只给起点和终点，把中间的生物按「谁吃谁」一环一环接上去，接错断链废一格能量',
    mission:
      '草原护林任务交给你！提示卡上只有起点和终点，中间的每一环要你自己想：谁吃上一环，谁又被下一环吃？把生物卡按顺序接上去，接错就断链、废一格能量；能量用完这一趟就结束了。',
    difficulty: '3 档护林',
    levels: [
      { name: '学徒', tag: '3 条链 · 3 格能量 · 2 张干扰' },
      { name: '巧匠', tag: '4 条链 · 3 格能量 · 3 张干扰' },
      { name: '大师', tag: '5 条链 · 2 格能量 · 3 张干扰' },
    ],
  },

  {
    id: 'light-circuit',
    title: '电路开关',
    mokoKey: 'curiousping',
    subject: '科学',
    desc: 'Game-Anything 风格电学小游戏：串联组要全部合上、并联组合一个就够，每拨一下耗一格电，拨错开关会弹回去',
    mission:
      '整条街的路灯都归你修！灯不亮，是开关没合上：串联那一组的开关要全部合上，并联那一组只要合上一个。每拨一下都要让灯更接近亮，拨错了开关弹回去、还白费一格电，电用完今天就得收工。',
    difficulty: '3 档修灯',
    levels: [
      { name: '学徒', tag: '3 盏灯 · 7 格电 · 2 组' },
      { name: '巧匠', tag: '4 盏灯 · 8 格电 · 3 组' },
      { name: '大师', tag: '5 盏灯 · 8 格电 · 3 组混联' },
    ],
  },

  {
    id: 'time-teller',
    title: '时间问答',
    mokoKey: 'moonping',
    subject: '数学',
    desc: 'Game-Anything 风格时间小游戏：把一天的作息按时刻先后排进时间轴，点早一张沙漏就漏一格',
    mission:
      '钟楼报时员今天嗓子哑了，靠你来排时间！每轮给你几张写着时刻的作息卡，从最早的时刻开始依次点进时间轴：点早了、点晚了沙漏都会漏一格，漏光就收工。一轮里一次都不点错，钟楼会多给你一枚准时徽章。',
    difficulty: '3 档报时',
    levels: [
      { name: '学徒', tag: '3 轮 · 4 张卡 · 整点与半点' },
      { name: '巧匠', tag: '4 轮 · 5 张卡 · 一刻与三刻' },
      { name: '大师', tag: '5 轮 · 6 张卡 · 中文读法' },
    ],
  },

  {
    id: 'magnet-poles',
    title: '磁铁相吸相斥',
    mokoKey: 'curiousping',
    subject: '科学',
    desc: 'Game-Anything 风格磁学小游戏：按关系牌把一排磁铁翻成同极相吸、异极相斥，每翻一下耗一格磁力，翻错磁铁会弹回',
    mission:
      '磁铁台面交给你了！相邻两块之间贴着一张关系牌：写着「相吸」就要同极朝右，写着「相斥」就要异极朝右。第一块被台座锁死，整排只有一种摆法：每翻一下都要让整排更接近摆好，翻错了磁铁弹回原位、还白费一格磁力，磁力用完就收工。',
    difficulty: '3 档吸铁',
    levels: [
      { name: '学徒', tag: '3 排磁铁 · 7 格磁力 · 3 块一排' },
      { name: '巧匠', tag: '4 排磁铁 · 8 格磁力 · 4 块一排' },
      { name: '大师', tag: '5 排磁铁 · 9 格磁力 · 5 块一排' },
    ],
  },
  {
    id: 'antonym-bridge',
    title: '反义词搭桥',
    mokoKey: 'curiousping',
    subject: '语文',
    desc: '反义词小游戏：左岸立着词牌，把反义词木料拖到中间的桥板上接通河桥，拖错一次桥板裂一道缝、耗掉一块木料',
    mission:
      '河上断了好几座桥，今天归你修！左岸木牌上写着一个词，木料台里只有一张是它的反义词。按住木牌拖到中间的空桥板上，桥就接通了；拖错了桥板会裂一道缝，那块木料白费，木料用完就收工。拖不方便也行：先点木牌，再点桥板。',
    difficulty: '3 档搭桥',
    levels: [
      { name: '学徒', tag: '3 座桥 · 4 块木料 · 4 张木牌' },
      { name: '巧匠', tag: '4 座桥 · 4 块木料 · 5 张木牌' },
      { name: '大师', tag: '5 座桥 · 3 块木料 · 6 张木牌' },
    ],
  },
  {
    id: 'shadow-clock',
    title: '影子时钟',
    mokoKey: 'moonping',
    subject: '科学',
    desc: 'Game-Anything 风格影子小游戏：按提示卡上的时刻和太阳方向，把该有的影子拖到杆子底下，拖错一次吹灭一根蜡烛',
    mission:
      '院子里的杆子今天归你看着！提示卡会告诉你几点钟、太阳在东边还是西边：上午影子朝左、下午朝右，太阳越高影子越短，正午几乎就在杆子底下。按住影子卡拖到杆子底下，放错了会吹灭一根蜡烛，蜡烛灭完天就黑了。',
    difficulty: '3 档看影',
    levels: [
      { name: '学徒', tag: '3 个时刻 · 3 支蜡烛 · 4 张影子' },
      { name: '巧匠', tag: '4 个时刻 · 3 支蜡烛 · 5 张影子' },
      { name: '大师', tag: '5 个时刻 · 2 支蜡烛 · 6 张影子' },
    ],
  },
  {
    id: 'tone-slide',
    title: '声调滑梯',
    mokoKey: 'singping',
    subject: '语文',
    desc: 'Game-Anything 风格声调小游戏：把音节小车拖到滑梯的四级台阶上，一声平、二声升、三声降升、四声降，停错一格就少一格滑梯油',
    mission:
      '四声就是滑梯的四级台阶：一声平平地滑下去，二声往上扬，三声先降再升，四声往下落。每题给你一个词语和一个汉字，先按 🔊 听一听，再把小车停到对的台阶上。停错了油就漏一格，油漏光就得收工。',
    difficulty: '3 档滑梯',
    levels: [
      { name: '学徒', tag: '4 趟 · 3 格油 · 常用字' },
      { name: '巧匠', tag: '5 趟 · 3 格油 · 词语里的声调' },
      { name: '大师', tag: '5 趟 · 2 格油 · 同一音节四个调' },
    ],
  },
  {
    id: 'float-sink',
    title: '浮沉实验',
    mokoKey: 'curiousping',
    subject: '科学',
    desc: 'Game-Anything 风格密度小游戏：看液体密度，把物体卡拖进「浮起来」「沉下去」两个筐，放错一次漏一格水',
    mission:
      '水盆交给你做实验！每盆液体上都写着密度（清水 1、盐水 1.1、食用油 0.92、蜂蜜 1.4），物体卡上也写着密度：比液体小的浮起来，比液体大的沉下去。按住物体卡拖进对的筐；放错了水漏一格，漏光今天就收工。',
    difficulty: '3 档浮沉',
    levels: [
      { name: '学徒', tag: '3 盆 · 每盆 3 个 · 3 格水' },
      { name: '巧匠', tag: '3 盆 · 每盆 4 个 · 3 格水 · 清水与盐水' },
      { name: '大师', tag: '4 盆 · 每盆 5 个 · 2 格水 · 四种液体' },
    ],
  },
  {
    id: 'shadow-measure',
    title: '影子测量',
    mokoKey: 'curiousping',
    subject: '科学',
    desc: 'Game-Anything 风格比例小游戏：标杆的高和影长都量好了，按「影长是几倍、高就是几倍」算出树高，把数字卡贴到木牌上，量错一次收一格卷尺',
    mission:
      '太阳底下什么都能量！标杆高 2 米、影子 3 米；大树只量到影子 6 米——影子是标杆的 2 倍，树也就是 2 个 2 米。先算影长是几倍，再把写着树高的数字卡贴到大树下面的木牌上。量错了卷尺收回一格，收光今天就收工。',
    difficulty: '3 档测量',
    levels: [
      { name: '学徒', tag: '3 棵树 · 3 格卷尺 · 整倍' },
      { name: '巧匠', tag: '4 棵树 · 3 格卷尺 · 一倍半' },
      { name: '大师', tag: '5 棵树 · 2 格卷尺 · 两倍半' },
    ],
  },
  {
    id: 'liquid-layers',
    title: '液体分层',
    mokoKey: 'curiousping',
    subject: '科学',
    desc: 'Game-Anything 风格密度小游戏：杯子里蜂蜜、清水、食用油三层叠着，把物体放到它该停的那两层交界，停错一次漏一格滴管',
    mission:
      '杯子里的液体排好了队：蜂蜜 1.4 垫底、清水 1 在中间、食用油 0.92 浮在最上面。物体放进去会一路下沉，直到碰上比自己重的液体才停下——所以要连比三个数：比油轻停油面上，比蜂蜜重落杯底。按住物体卡拖到「油面上」「油水之间」「水蜜之间」「杯底」之一；停错了滴管漏一格，漏光今天就收工。',
    difficulty: '3 档分层',
    levels: [
      { name: '学徒', tag: '3 杯 · 每杯 3 个 · 3 格滴管' },
      { name: '巧匠', tag: '4 杯 · 每杯 4 个 · 3 格滴管' },
      { name: '大师', tag: '5 杯 · 每杯 5 个 · 2 格滴管' },
    ],
  },
];

/** 萌可成长时长（分钟级，便于孩子体验，可在设置里调整） */
export const GROWTH_MIN = { settled: 10, playing: 30, friend: 60 };
// 经济常量已统一收口到 src/lib/economy.ts（单一事实来源），此处 import 供本文件使用，
// 并再导出以保持兼容（其他模块仍可从 moko 导入这些常量，无循环依赖）。
import {
  STAR_PER_FRIEND,
  SUN_PER_SUBJECT,
  PROSPERITY_BONUS,
  SHIELD_STREAK_REQ,
  COST_SPRAY,
  COST_SHIELD,
  COST_FREEZE,
} from './economy';
export { STAR_PER_FRIEND, SUN_PER_SUBJECT, PROSPERITY_BONUS, SHIELD_STREAK_REQ };

/** 魔法商店（阳光能量消费） */
export const magicShop = [
  {
    key: 'spray',
    name: '魔法喷雾',
    cost: COST_SPRAY,
    icon: '🧴',
    desc: '帮乐美捉回所有捣蛋萌可 + 安抚全体萌可至满格心情 + 找回被藏星星币的 50%',
  },
  {
    key: 'shield',
    name: '护盾',
    cost: COST_SHIELD,
    icon: '🛡️',
    desc: `帮乐美挡住一次捣蛋萌可（需连续打卡 ${SHIELD_STREAK_REQ} 天才能兑换，兑换后自动装备）`,
  },
  {
    // ⚠️ 价格必须用 economy.ts 的 COST_FREEZE：实际扣费走 castle.ts 的常量，
    // 展示走这里的 cost。写死数字的话，调一次价，展示价和扣费就会分叉。
    key: 'freeze',
    name: '冰冻徽章',
    cost: COST_FREEZE,
    icon: '🧊',
    desc: '下次漏卡时自动消耗，保护一天连胜不中断（可叠加）',
  },
];

/** 星星币商城（长期激励） */
export const starShop = [
  { key: 'cert', name: '🏆 虚拟奖状', cost: 30, icon: '🏆', desc: '可下载打印的专属成就奖状' },
  { key: 'frame', name: '🖼️ 金色头像框', cost: 50, icon: '🖼️', desc: '金色边框，让萌可头像更闪亮' },
  { key: 'frame_silver', name: '🥈 银光头像框', cost: 30, icon: '🥈', desc: '银色边框，简约优雅' },
  {
    key: 'frame_rainbow',
    name: '🌈 彩虹头像框',
    cost: 60,
    icon: '🌈',
    desc: '彩虹渐变边框，会变色哦',
  },
  { key: 'frame_star', name: '⭐ 星光头像框', cost: 40, icon: '⭐', desc: '星光闪烁的可爱边框' },
  { key: 'frame_heart', name: '💗 爱心头像框', cost: 40, icon: '💗', desc: '粉红爱心边框' },
  { key: 'frame_crown', name: '👑 皇冠头像框', cost: 60, icon: '👑', desc: '皇冠造型，尊贵专属' },
  {
    key: 'badge_star',
    name: '⭐ 星星勋章',
    cost: 20,
    icon: '⭐',
    desc: '在萌可头像上角装饰一颗小星星',
  },
  {
    key: 'badge_heart',
    name: '💗 爱心勋章',
    cost: 20,
    icon: '💗',
    desc: '在萌可头像上角装饰一颗小爱心',
  },
  {
    key: 'outfit',
    name: '🎀 专属萌可装扮',
    cost: 60,
    icon: '🎀',
    desc: '给喜欢的萌可换上可爱装扮',
  },
  {
    key: 'skin_star',
    name: '🏰 星空城堡皮肤',
    cost: 80,
    icon: '🌌',
    desc: '把城堡变成梦幻星空主题',
  },
  {
    key: 'skin_candy',
    name: '🍬 糖果城堡皮肤',
    cost: 80,
    icon: '🍬',
    desc: '把城堡变成甜甜蜜糖主题',
  },
  {
    key: 'skin_ocean',
    name: '🌊 海洋城堡皮肤',
    cost: 80,
    icon: '🌊',
    desc: '把城堡变成清凉海洋主题',
  },
  {
    key: 'skin_garden',
    name: '🌸 花园城堡皮肤',
    cost: 80,
    icon: '🌸',
    desc: '把城堡变成繁花花园主题',
  },
  {
    key: 'skin_magic',
    name: '🔮 魔法城堡皮肤',
    cost: 80,
    icon: '🔮',
    desc: '把城堡变成神秘魔法主题',
  },
  {
    key: 'deco_bookshelf',
    name: '📚 萌可书架',
    cost: 25,
    icon: '📚',
    desc: '装满故事书的小书架，放在城堡里很好看',
  },
  {
    key: 'deco_plant',
    name: '🌱 幸运盆栽',
    cost: 15,
    icon: '🌱',
    desc: '会发光的绿色小盆栽，据说能带来好运',
  },
  {
    key: 'deco_telescope',
    name: '🔭 星星望远镜',
    cost: 35,
    icon: '🔭',
    desc: '能看到很远很远的星星，天文爱好者的标配',
  },
  {
    key: 'deco_drum',
    name: '🥁 节奏小鼓',
    cost: 20,
    icon: '🥁',
    desc: '咚咚咚，节奏感满满，学习累了敲一敲',
  },
  {
    key: 'deco_guitar',
    name: '🎸 迷你吉他',
    cost: 30,
    icon: '🎸',
    desc: '弹一首小曲，唱唱萌可都会跟着哼',
  },
  {
    key: 'deco_painting',
    name: '🎨 萌可画作',
    cost: 25,
    icon: '🎨',
    desc: '程程画的画，挂在城堡墙上最漂亮',
  },
  {
    key: 'deco_robot',
    name: '🤖 学习机器人',
    cost: 40,
    icon: '🤖',
    desc: '会闪灯的机器人小助手，陪你一起复习',
  },
  { key: 'deco_wand', name: '✨ 魔法棒', cost: 30, icon: '✨', desc: '闪闪发光的魔法棒，变变变！' },
  {
    key: 'deco_lamp',
    name: '💡 星星台灯',
    cost: 20,
    icon: '💡',
    desc: '暖暖的星光灯光，晚上读书再也不怕黑',
  },
  {
    key: 'deco_candy',
    name: '🍭 糖果机',
    cost: 25,
    icon: '🍭',
    desc: '里面装满五颜六色的糖果，棉花糖萌可最爱',
  },
  {
    key: 'deco_fountain',
    name: '⛲ 迷你喷泉',
    cost: 45,
    icon: '⛲',
    desc: '城堡里的小喷泉，水花闪闪的很好看',
  },
  {
    key: 'deco_balloon',
    name: '🎈 气球篮',
    cost: 15,
    icon: '🎈',
    desc: '五颜六色的气球，让城堡更有节日气氛',
  },
  {
    key: 'deco_chest',
    name: '🎁 宝箱',
    cost: 35,
    icon: '🎁',
    desc: '里面藏着神秘宝物，说不定是惊喜礼物',
  },
  {
    key: 'deco_music',
    name: '🎵 音乐盒',
    cost: 25,
    icon: '🎵',
    desc: '旋转的音乐盒，播放温柔的摇篮曲',
  },
  {
    key: 'deco_map',
    name: '🗺️ 冒险地图',
    cost: 20,
    icon: '🗺️',
    desc: '标注了萌可王国所有地点的地图',
  },
  {
    key: 'deco_clock',
    name: '⏰ 萌可时钟',
    cost: 25,
    icon: '⏰',
    desc: '圆圆的时钟，叮叮当当提醒学习时间',
  },
];

/**
 * 预设奖励模板（真实生活奖励，用「积分」兑换）。
 * 家长在「兑换管理」里可以一键套用这些模板快速给孩子发奖励，
 * 也方便孩子理解「攒积分能换到什么」。cost 为建议积分值，可改。
 */
export const REWARD_TEMPLATES = [
  { name: '去公园玩一小时', cost: 30 },
  { name: '多看一集动画片', cost: 20 },
  { name: '吃一个冰淇淋', cost: 15 },
  { name: '周末去游乐园', cost: 100 },
  { name: '和爸爸妈妈做手工', cost: 25 },
  { name: '晚睡 15 分钟', cost: 40 },
  { name: '邀请好朋友来玩', cost: 60 },
  { name: '买一本喜欢的书', cost: 50 },
  { name: '多玩 20 分钟游戏', cost: 35 },
  { name: '点一份喜欢的晚餐', cost: 45 },
];
