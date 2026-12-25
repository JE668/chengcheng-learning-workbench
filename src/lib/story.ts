import { mokoCollection, mokoCollectionByName } from './moko-collection';
import type { MokoChar } from './types';
import { buildAutoQuiz, buildAutoStory, hashStr, seededShuffle } from './story-quiz';

/** 单个剧情章节（捕捉一只萌可） */
export interface StoryChapter {
  id: string;
  title: string;
  mokoName: string; // 必须存在于 mokoCollection 的真实萌可名字
  mokoKey?: string; // 直接关联图鉴萌可 key（优先于 mokoName 解析，避免重名/改名失效）
  emoji: string;
  gradient: string; // tailwind 渐变类，用于卡片主题色
  scene: string; // 副标题 / 场景
  /** 故事系列（分组用）：主线归 guide，图鉴远征按图鉴 category */
  category?: StoryCategory;
  /** 先完成对应学习模块（≥1 星）才解锁本集剧情；不设置则默认只受线性推进解锁 */
  module?: StoryChapterModuleReq;
  paragraphs: string[]; // 剧情文字（适合一年级孩子）
  tip?: string; // 给程程的小提示
  quiz?: StoryQuiz; // 读完故事后的小问题（答对才能捕捉萌可）
}

/** 读完故事后的小互动题：4 选 1，answer 为正确选项下标 */
export interface StoryQuiz {
  q: string;
  options: string[];
  answer: number;
  /** 题目类型：用于前端展示不同交互/难度标识 */
  type?: 'recall' | 'math' | 'logic' | 'chinese' | 'english' | 'identify';
  /** 解题提示（如算式过程），可选；前端可读给孩子听 */
  explain?: string;
  /** 题型标签（复盘 / 成长册按类统计用） */
  tag?: string;
}

/** 解锁条件：先完成某学习模块（拿到 ≥1 星）才能读/捕捉这一集。不设置则默认只受线性推进解锁。 */
export interface StoryChapterModuleReq {
  subject: string; // chinese / math / english
  key: string; // study-modules.ts 里的模块 key
}

/* ------------------------------------------------------------------ *
 * 系列（分类）相关的文案/配色，用于「图鉴远征」自动生成的章节
 * ------------------------------------------------------------------ */
export const CAT_LABEL: Record<string, string> = {
  royal: '皇室萌可',
  mo: '魔方萌可',
  key: '钥匙萌可',
  jewel: '闪亮宝石萌可',
  sweetie: '魔法甜心萌可',
  star: '闪耀流星萌可',
  princess: '闪亮公主萌可',
  prince: '王子萌可',
  villain: '反派萌可',
  legend: '传奇萌可',
  guide: '引导萌可',
  trouble: '捣蛋萌可',
};

export const CAT_GRADIENT: Record<string, string> = {
  royal: 'from-moko-pink to-moko-rose',
  mo: 'from-moko-cyan to-moko-blue',
  key: 'from-moko-violet to-moko-purple',
  jewel: 'from-moko-purple to-moko-violet',
  sweetie: 'from-moko-pink to-moko-rose',
  star: 'from-moko-cyan to-moko-blue',
  princess: 'from-moko-gold to-moko-yellow',
  prince: 'from-moko-blue to-moko-cyan',
  villain: 'from-slate-500 to-slate-600',
  legend: 'from-moko-gold to-moko-yellow',
  guide: 'from-moko-rose to-moko-pink',
  trouble: 'from-slate-600 to-slate-700',
};

/** 该系列萌可陪程程一起做什么（融进剧情第 2 段） */
export const CAT_THEME: Record<string, string> = {
  royal: '认字读诗',
  mo: '魔法变身',
  key: '解开知识谜题',
  jewel: '数数宝石',
  sweetie: '甜甜地复习',
  star: '看星星许愿',
  princess: '优雅地起舞',
  prince: '守护伙伴',
  villain: '把调皮鬼送回家',
  legend: '见证奇迹',
  guide: '领航探险',
  trouble: '把小淘气哄好',
};

/** 给程程的小提示（第 3 段） */
export const CAT_TIP: Record<string, string> = {
  royal: '皇室萌可最讲礼貌，见到字宝宝要问好哦～',
  mo: '魔方萌可会变魔术，变出满满的学习劲头！',
  key: '钥匙萌可说：每一个「为什么」都是一把小钥匙。',
  jewel: '宝石越数越亮，数学也越练越棒！',
  sweetie: '学累了就来甜甜圈工厂歇一歇～',
  star: '对着流星许个愿，然后一步一步去实现它。',
  princess: '像小公主一样优雅，写字也漂漂亮亮。',
  prince: '王子的剑守护大家，勇气也会保护你。',
  villain: '调皮鬼只是想玩，陪它玩完就送它回家吧。',
  legend: '传说中的萌可，会带来意想不到的幸运！',
  guide: '乐美公主的爱心魔杖，永远为你领航。',
  trouble: '小淘气最爱恶作剧，温柔对它就好啦。',
};

/** 每系列的备选标题，按下标取，制造一点变化 */
export const CAT_TITLE: Record<string, string[]> = {
  royal: ['皇宫新朋友', '皇室小客人', '城堡来客'],
  mo: ['魔方奇遇', '奇妙的一天', '魔法变身记'],
  key: ['钥匙秘境', '知识宝盒', '解谜小能手'],
  jewel: ['宝石矿洞', '闪亮一刻', '宝藏探险'],
  sweetie: ['甜甜圈工厂', '糖果派对', '甜蜜时光'],
  star: ['流星之夜', '星星许愿', '天文冒险'],
  princess: ['公主的下午', '闪亮加冕', '优雅舞会'],
  prince: ['王子的守护', '骑士精神', '勇敢出击'],
  villain: ['调皮鬼来了', '捣蛋大作战', '送它回家'],
  legend: ['传说降临', '奇迹时刻', '传奇故事'],
  guide: ['领航时刻', '乐美同行'],
  trouble: ['小淘气', '恶作剧风波'],
};

/* ------------------------------------------------------------------ *
 * 12 集「主线剧情」——ch1~ch3 保留原文案与 id，ch4~ch12 统一到夏妮镇世界观；
 * 所有章节 id 保持不变，向后兼容已写入 story_progress 的记录
 * ------------------------------------------------------------------ */
export const HERO_CHAPTERS: StoryChapter[] = [
  {
    id: 'ch1-love',
    title: '初遇爱心萌可',
    mokoName: '爱心萌可',
    mokoKey: 'col_01_爱心萌可_render',
    emoji: '💗',
    gradient: 'from-moko-pink to-moko-rose',
    scene: '第1集 · 情感星球与夏妮镇',
    module: { subject: 'chinese', key: 'characters' },
    paragraphs: [
      '情感星球的乐美公主不小心解开了心之魔方的封印，管理内心情感的萌可们飞散到了地球的夏妮镇。',
      '乐美带着萌可镜盒在夏妮镇寻找萌可，遇见了举着爱心镜子的爱心萌可。',
      '「啾~ 我是爱心萌可！」爱心萌可把镜子轻轻一照，一道爱心光波落在程程的书本上，生字都亮了起来。',
    ],
    tip: '语文里藏着好多字宝宝，和乐美公主、爱心萌可一起去夏妮镇找它们吧！',
    quiz: {
      q: '爱心萌可是用什么本领，照亮了程程书本上的生字呀？',
      options: ['爱心光波', '勇气闪光', '希望之水柱', '魔法钥匙'],
      answer: 0,
      type: 'recall',
      tag: '故事理解',
    },
  },
  {
    id: 'ch2-courage',
    title: '正正萌可的书本数学',
    mokoName: '正正萌可',
    mokoKey: 'col_01_正正萌可_render',
    emoji: '📖',
    gradient: 'from-moko-blue to-moko-cyan',
    scene: '第4集 · 皇室萌可正正萌可',
    module: { subject: 'math', key: 'count' },
    paragraphs: [
      '爱心萌可带着程程来到夏妮镇的数字森林，正正萌可抱着一本厚厚的书走来。',
      '「敬礼！我是正正萌可！」他翻开书本说，「算式写错了没关系，找到错在哪里，把它改正就好！」',
      '程程跟着正正萌可数呀算呀，把每一道算式都写得整整齐齐。',
    ],
    tip: '数学就像闯关游戏，算对一步就前进一格！',
    quiz: {
      q: '程程在数字森林里看见 3 棵苹果树，每棵树上有 4 个苹果。正正萌可问：一共有几个苹果？',
      options: ['7', '12', '9', '10'],
      answer: 1,
      type: 'math',
      tag: '表内乘法',
    },
  },
  {
    id: 'ch3-sing',
    title: '唱唱的英语歌',
    mokoName: '唱唱萌可',
    mokoKey: 'col_01_唱唱萌可_render',
    emoji: '🎵',
    gradient: 'from-moko-yellow to-moko-gold',
    scene: '第12集 · 皇室萌可唱唱萌可',
    module: { subject: 'english', key: 'letters' },
    paragraphs: [
      '夏妮镇的舞台上，唱唱萌可举着麦克风唱起了歌。',
      '「啦啦~ 我是唱唱萌可！」她用歌声教程程念出了一个个英文字母和单词，连台下的小萌可都跟着跳起舞来。',
      '程程跟着哼唱，发现英语原来这么好听。',
    ],
    tip: '把单词唱成歌，记起来就轻松多啦！',
    quiz: {
      q: '唱唱萌可教程程的单词 "apple" 里，第一个字母发什么音？',
      options: ['/æ/ (啊)', '/e/ (额)', '/i/ (依)', '/o/ (哦)'],
      answer: 0,
      type: 'english',
      tag: '字母发音',
    },
  },
  {
    id: 'ch4-mermaid',
    title: '潮汐长堤的秘密',
    mokoName: '人鱼萌可',
    mokoKey: 'col_04_人鱼萌可_render',
    emoji: '🧜',
    gradient: 'from-moko-violet to-moko-purple',
    scene: '第四集 · 夏妮镇海滨长堤',
    paragraphs: [
      '放学后，乐美公主带着程程来到夏妮镇的海边长堤。海浪退下去的地方，露出一扇刻着鱼尾花纹的小石门。',
      '「扑通！」人鱼萌可从浪花里探出头来，尾巴上挂着亮晶晶的水珠。「想知道石门后面的秘密？先帮我数清楚今天的潮汐台阶吧！」',
      '程程跟着人鱼萌可一级一级地数，又用贝壳钥匙解开石门上的小题。石门慢慢打开，里面是一间装满海洋故事的小书屋。',
      '人鱼萌可笑着说：「每一个「为什么」，都是一把打开新世界的钥匙哦。」',
    ],
    tip: '遇到不会的题别着急，像程程数台阶一样，一步一步来。',
    quiz: {
      q: '海边的石门一共有 18 级潮汐台阶，人鱼萌可和程程已经数了 9 级，还剩几级没有数？',
      options: ['9', '8', '10', '7'],
      answer: 0,
      type: 'math',
      tag: '退位减法',
      explain: '18 − 9 = 9。个位 8 不够减 9，从十位借 1，18 − 9 = 9。',
    },
  },
  {
    id: 'ch5-share',
    title: '周末集市的宝石糖',
    mokoName: '分享萌可',
    mokoKey: 'col_03_分享萌可_render',
    emoji: '💎',
    gradient: 'from-moko-purple to-moko-violet',
    scene: '第五集 · 夏妮镇周末集市',
    paragraphs: [
      '星期六的夏妮镇广场格外热闹，彩色的小帐篷一个挨着一个，原来是周末集市开张啦！',
      '分享萌可的小摊上摆着一只玻璃罐，里面装着亮晶晶的宝石糖。「这是我帮糖果店叔叔做的，可甜啦！」',
      '来了 4 个小伙伴，分享萌可把 20 颗宝石糖一颗一颗平均分给大家，每个小伙伴都拿到了同样多。程程也把自己带回的小饼干分给了乐美公主。',
      '分享萌可眨眨眼：「好东西要和大家一起分享，才会变得更甜哦！」',
    ],
    tip: '有好吃的好玩的，试着分给身边的朋友，快乐会变成两份。',
    quiz: {
      q: '分享萌可有 20 颗宝石糖，平均分给 4 个小伙伴，每个小伙伴能分到几颗？',
      options: ['4', '5', '6', '8'],
      answer: 1,
      type: 'math',
      tag: '平均分',
      explain: '20 ÷ 4 = 5，每人分到 5 颗。',
    },
  },
  {
    id: 'ch6-cotton',
    title: '转角甜品屋的甜甜圈',
    mokoName: '棉花糖萌可',
    mokoKey: 'col_05_棉花糖萌可_render',
    emoji: '🍩',
    gradient: 'from-moko-pink to-moko-rose',
    scene: '第六集 · 夏妮镇转角甜品屋',
    paragraphs: [
      '夏妮镇街角新开了一家甜品屋，门口挂着粉色的招牌，一阵甜甜的香味顺着风飘了过来。',
      '系着围裙的棉花糖萌可正在烤甜甜圈，她端出一盘刚出炉的圆滚滚的甜甜圈，笑着说：「软软的，甜甜的，先尝尝我的手艺吧！」',
      '程程帮棉花糖萌可数好甜甜圈，先把学过的古诗背了一遍，才开心地咬下一口。咦，白天没记住的生字，好像一下子都变简单了。',
      '「学习累了就歇一歇，吃点小点心，再出发也不迟呀。」棉花糖萌可软乎乎地说。',
    ],
    tip: '学习累了可以休息一下，喝口水、吃点水果，再接着努力。',
    quiz: {
      q: '棉花糖萌可烤了 18 个甜甜圈，送给程程 5 个，送给乐美公主 4 个，还剩下几个？',
      options: ['8', '9', '10', '7'],
      answer: 1,
      type: 'math',
      tag: '连减',
      explain: '18 − 5 − 4 = 9，先算 18 − 5 = 13，再算 13 − 4 = 9。',
    },
  },
  {
    id: 'ch7-kiss',
    title: '老钟楼上的流星雨',
    mokoName: '亲亲萌可',
    mokoKey: 'col_06_亲亲萌可_render',
    emoji: '☄️',
    gradient: 'from-moko-cyan to-moko-blue',
    scene: '第七集 · 夏妮镇老钟楼天台',
    paragraphs: [
      '这天傍晚，夏妮镇的老钟楼下挤满了人。大家都仰着头，等着一年一次的流星雨。',
      '「快看，流星来啦！」亲亲萌可扇着亮闪闪的小翅膀落在天台栏杆上，「快闭上眼睛许个愿吧！」',
      '亲亲萌可、程程和另外 3 个小伙伴，一共 4 个人，每个人都在心里许了 2 个愿望。流星拖着长长的尾巴划过夜空，像给愿望画了一道金边。',
      '程程把愿望悄悄写在日记本上：希望明天也能和萌可们一起认真学习。',
    ],
    tip: '许下愿望之后，再为它做一件小小的事，愿望就会离你更近一步。',
    quiz: {
      q: '亲亲萌可和 3 个小伙伴一起看流星，每人许了 2 个愿望，他们一共许了几个愿望？',
      options: ['6', '7', '8', '9'],
      answer: 2,
      type: 'math',
      tag: '表内乘法',
      explain: '亲亲萌可加上 3 个小伙伴，一共 4 人；4 × 2 = 8，所以一共许了 8 个愿望。',
    },
  },
  {
    id: 'ch8-moon',
    title: '钟声里的月光',
    mokoName: '月光萌可',
    mokoKey: 'col_01_月光萌可_render',
    emoji: '🌙',
    gradient: 'from-moko-violet to-moko-blue',
    scene: '第八集 · 夏妮镇老钟楼',
    paragraphs: [
      '夜晚的夏妮镇安静下来，只有老钟楼上的小灯还亮着。月光像一条银色的毯子，轻轻盖在屋顶上。',
      '月光萌可捧着月亮形状的小灯笼出现了：「月光之下，数到一百！程程，你愿意陪我把今晚的星星数完吗？」',
      '程程和月光萌可趴在窗台边，前半夜数了 28 颗，后半夜又数了 36 颗。数着数着，程程打了一个小哈欠，觉得夜晚又温柔又安心。',
      '「晚安，程程。明天醒来，我们再把没数完的星星接着数。」',
    ],
    tip: '睡前可以数数星星、听听轻音乐，让自己慢慢安静下来。',
    quiz: {
      q: '月光萌可和程程数星星，前半夜数了 28 颗，后半夜又数了 36 颗，一共数了几颗？',
      options: ['54', '64', '63', '66'],
      answer: 1,
      type: 'math',
      tag: '两位数进位加',
      explain: '28 + 36 = 64。个位 8 + 6 = 14，写 4 进 1；十位 2 + 3 + 1 = 6，所以是 64。',
    },
  },
  {
    id: 'ch9-lucky',
    title: '四叶草广场的约定',
    mokoName: '幸运萌可',
    mokoKey: 'col_10_幸运萌可_render',
    emoji: '🍀',
    gradient: 'from-moko-gold to-moko-yellow',
    scene: '第九集 · 夏妮镇四叶草广场',
    paragraphs: [
      '走过了海边、集市和钟楼，程程来到了夏妮镇中心的四叶草广场。草地上，幸运萌可正托着一株绿油油的四叶草等他。',
      '「你一路认真学习、勇敢分享，真了不起！」幸运萌可把四叶草递给程程，「这是我们的约定——以后也要天天学习、天天开心哦。」',
      '程程小心地把四叶草夹进书本里。广场的喷泉叮咚作响，好像也在为这段旅程鼓掌。',
      '不过，乐美公主的萌可镜盒忽然闪了一下——镜面上浮现出三个熟悉的名字：勇气、盼盼、幸福。「还有三位皇室伙伴在等你呢！」乐美笑着说。',
    ],
    tip: '一段旅程的结束，也是新旅程的开始。打开图鉴，看看还有谁在等你。',
    quiz: {
      q: '幸运萌可送给程程 5 株四叶草，每株四叶草有 4 片叶子，一共有几片叶子？',
      options: ['15', '20', '18', '16'],
      answer: 1,
      type: 'math',
      tag: '表内乘法',
      explain: '5 × 4 = 20，一共有 20 片叶子。',
    },
  },
  {
    id: 'ch10-courage',
    title: '勇气接力赛',
    mokoName: '勇气萌可',
    mokoKey: 'col_01_勇气萌可_render',
    emoji: '💪',
    gradient: 'from-moko-cyan to-moko-blue',
    scene: '第十集 · 夏妮镇运动场',
    paragraphs: [
      '第二天一早，夏妮镇的运动场上响起了清脆的哨声。原来今天要举行一场「勇气接力赛」，每个小朋友都要跑一棒。',
      '轮到程程时，他看着长长的跑道，心里有点发怵：「要是跑不快怎么办？」勇气萌可把接力棒塞到他手里，大声说：「哈哈，我是勇气萌可，冲呀！勇敢不是不怕，是害怕也愿意往前跑！」',
      '程程深吸一口气迈开脚步。风从耳边呼呼吹过，他跨过一个个小跨栏，把接力棒稳稳交到了下一个伙伴手里。',
      '勇气萌可竖起大拇指：「你刚才那一步，就是最棒的勇气！」',
    ],
    tip: '遇到难一点的题，先勇敢地写下第一步，你会发现自己比想象中更厉害。',
    quiz: {
      q: '接力赛的跑道上一共放了 4 排跨栏，每排有 5 个，程程要跨过多少个跨栏？',
      options: ['15', '16', '20', '24'],
      answer: 2,
      type: 'math',
      tag: '表内乘法',
      explain: '4 × 5 = 20，一共要跨过 20 个跨栏。',
    },
  },
  {
    id: 'ch11-hope',
    title: '公园里的树苗',
    mokoName: '盼盼萌可',
    mokoKey: 'col_01_盼盼萌可_render',
    emoji: '🌱',
    gradient: 'from-moko-green to-moko-cyan',
    scene: '第十一集 · 夏妮镇小公园',
    paragraphs: [
      '春天的周末，夏妮镇的小公园里多了一棵棵嫩绿的小树苗。盼盼萌可提着一个小水壶，正在给它们浇水。',
      '「锵锵，我是盼盼萌可，希望满满！」盼盼萌可把一棵树苗递给程程，「希望呀，不是等来的，是每天浇一点水、做一点小事，慢慢长大的。」',
      '程程和盼盼萌可一起种下树苗，又在树旁插了一块小木牌，上面写着：「每天进步一点点。」',
      '微风吹过，小树苗轻轻摇了摇叶子，好像在向程程点头。',
    ],
    tip: '把大愿望分成每天都能做到的小事，坚持浇灌，它就会发芽。',
    quiz: {
      q: '程程和伙伴们种了 3 排树苗，每排 4 棵，盼盼萌可又单独种了 2 棵。他们一共种了多少棵树苗？',
      options: ['12', '13', '14', '16'],
      answer: 2,
      type: 'math',
      tag: '乘加',
      explain: '先算 3 排树苗：3 × 4 = 12（棵），再加上单独种的 2 棵：12 + 2 = 14（棵）。',
    },
  },
  {
    id: 'ch12-happiness',
    title: '萌可之家的幸福晚餐',
    mokoName: '幸福萌可',
    mokoKey: 'col_01_幸福萌可_render',
    emoji: '🌼',
    gradient: 'from-moko-orange to-moko-yellow',
    scene: '第十二集 · 夏妮镇萌可之家',
    paragraphs: [
      '傍晚，夏妮镇的灯一盏一盏亮了起来。乐美公主带着程程来到萌可之家，院子里已经摆好了一张长长的餐桌。',
      '爱心萌可、正正萌可、唱唱萌可、勇气萌可、盼盼萌可和幸福萌可都来啦！大家把自己最喜欢的点心摆上桌，正正萌可还把今天算对的题讲给大家听。',
      '幸福萌可给每个人都倒满果汁，笑眯眯地说：「幸福不是很大的事情，是有人陪你一起学习，一起分享，一起慢慢长大。」',
      '程程举起杯子和大家碰杯。夜风里，萌可之家的窗户透出暖暖的光，夏妮镇的这个傍晚，成了程程心里最甜的一页。',
    ],
    tip: '今天你也是认真学习的小朋友！把这一章读给爸爸妈妈听，再抱抱他们吧。',
    quiz: {
      q: '幸福萌可端来 3 盘小饼干，每盘有 4 块，大家吃了 2 块，还剩几块？',
      options: ['10', '12', '8', '6'],
      answer: 0,
      type: 'math',
      tag: '乘减',
      explain: '先算一共有多少块：3 × 4 = 12（块），再算吃了 2 块后还剩：12 − 2 = 10（块）。',
    },
  },
];

/** 主线登场的核心萌可名字（其余图鉴萌可自动生成「图鉴远征」章节） */
export const HERO_NAMES = new Set(HERO_CHAPTERS.map((c) => c.mokoName));

// 主线 12 集的题做确定性洗牌，让正确选项位置每次都不同（但仍可答对）
const HERO_CHAPTERS_Q = HERO_CHAPTERS.map((c) =>
  c.quiz ? { ...c, quiz: shuffleQuiz(c.quiz, c.id) } : c
);

/* ------------------------------------------------------------------ *
 * 「图鉴远征」——把图鉴里其余的萌可都做进剧情
 * 每份图鉴萌可自动生成一集，按系列顺序排列，捕捉它即可入驻城堡。
 * 这样「看完所有剧情」=「集齐整个图鉴」。
 * ------------------------------------------------------------------ */

// 对题目选项做确定性洗牌，避免正确项总在 A（孩子会瞎猜第一个）；种子来自章节 id，保证服务端/客户端一致
function shuffleQuiz(q: StoryQuiz, seedStr: string): StoryQuiz {
  const opts = seededShuffle(q.options, hashStr(seedStr));
  return { ...q, options: opts, answer: opts.indexOf(q.options[q.answer]) };
}

function buildAutoChapter(m: MokoChar, idx: number): StoryChapter {
  const cat = m.category;
  const label = CAT_LABEL[cat] ?? '萌可';
  const titles = CAT_TITLE[cat] ?? ['奇遇'];
  const title = titles[idx % titles.length];
  const rawTip = CAT_TIP[cat] ?? `和${m.name}做朋友，每天都有新惊喜～`;
  // 让 tip 带上萌可名字，每只萌可的 tip 不再一模一样
  const tip = `${m.name}说：${rawTip}`;
  return {
    id: m.key,
    title,
    mokoName: m.name,
    mokoKey: m.key,
    emoji: m.emoji,
    gradient: CAT_GRADIENT[cat] ?? 'from-moko-pink to-moko-rose',
    scene: `图鉴远征 · ${label}`,
    category: cat as StoryCategory,
    paragraphs: buildAutoStory(m).paragraphs,
    tip,
    quiz: buildAutoQuiz(m),
  };
}

export const autoChapters: StoryChapter[] = mokoCollection
  .filter((m) => !HERO_NAMES.has(m.name))
  .map((m, i) => buildAutoChapter(m, i));

/**
 * 萌可剧情：先走 12 集「主线」，再进入「图鉴远征」——
 * 按图鉴系列把其余萌可一只一只做进剧情，捕到上一只才会遇到下一只。
 * 把全部剧情走完，就等于集齐了整个图鉴。
 */
export const storyChapters: StoryChapter[] = [...HERO_CHAPTERS_Q, ...autoChapters];

/**
 * 章节列表元数据（不含正文 paragraphs/tip/quiz）。
 * 故事页首屏只传这些，正文展开/朗读时再走 /api/story/chapter 按需取，
 * 不让整本书的正文都打进客户端 JS 包。
 */
export type StorySummary = Omit<StoryChapter, 'paragraphs' | 'tip' | 'quiz'>;

/** 故事系列（分组用）：主线故事归到 guide，图鉴远征按图鉴里的 category 归类 */
export type StoryCategory =
  | 'guide'
  | 'royal'
  | 'mo'
  | 'key'
  | 'jewel'
  | 'sweetie'
  | 'star'
  | 'princess'
  | 'prince'
  | 'legend'
  | 'villain';

export const storySummaries: StorySummary[] = storyChapters.map((c) => ({
  id: c.id,
  title: c.title,
  mokoName: c.mokoName,
  mokoKey: c.mokoKey,
  emoji: c.emoji,
  gradient: c.gradient,
  scene: c.scene,
  module: c.module,
  category: (c.category ?? 'guide') as StoryCategory,
}));

/** 把章节里的萌可名字解析成数据集中真实的 key（用于写入 moko_owned） */
export function resolveChapterMokoKey(name: string): string | null {
  return mokoCollectionByName[name]?.key ?? null;
}

export function getChapter(id: string): StoryChapter | undefined {
  return storyChapters.find((c) => c.id === id);
}

/**
 * 取某章节针对某个孩子的题目（多娃差异化，2026-10-17）：
 * - 主线章节（手写题）：所有孩子同一题——题目本身设计给剧情，无差异化需求。
 * - 图鉴远征章节（buildAutoQuiz）：childId 混入种子，每个孩子各出一版，
 *   二宝没法照抄大宝背好的答案。
 * 服务端 quiz 验证与客户端取题**必须同源**走这里，否则答案对不上。
 * （子章节按 mokoKey 反查 mokoCollection 重建题目，确定性种子保证每次一致。）
 */
export function getChapterQuiz(id: string, childId: number): StoryQuiz | null {
  const chapter = getChapter(id);
  if (!chapter) return null;
  // 主线手写题：全局一致。⚠️ 用 HERO_NAMES 判断而不是 HERO_CHAPTERS.includes——
  // 主线章节经 HERO_CHAPTERS_Q 洗牌后是**新对象**，引用比对永远 false。
  if (HERO_NAMES.has(chapter.mokoName)) return chapter.quiz ?? null;
  // 远征自动题：按 childId 重算（章节 id 即 moko key，见 buildAutoChapter）
  const m = mokoCollection.find((x) => x.key === (chapter.mokoKey ?? chapter.mokoName));
  if (!m) return chapter.quiz ?? null; // 兜底：找不到数据时退回全局题
  return buildAutoQuiz(m, childId);
}

export function getChapterIndex(id: string): number {
  return storyChapters.findIndex((c) => c.id === id);
}
