import { mokoCollection, mokoCollectionByName } from './moko-collection';
import type { MokoChar } from './types';

/** 单个剧情章节（捕捉一只萌可） */
export interface StoryChapter {
  id: string;
  title: string;
  mokoName: string; // 必须存在于 mokoCollection 的真实萌可名字
  mokoKey?: string; // 直接关联图鉴萌可 key（优先于 mokoName 解析，避免重名/改名失效）
  emoji: string;
  gradient: string; // tailwind 渐变类，用于卡片主题色
  scene: string; // 副标题 / 场景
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
 * 9 集「主线剧情」——保留原文案与 id，向后兼容已写入 story_progress 的记录
 * ------------------------------------------------------------------ */
export const HERO_CHAPTERS: StoryChapter[] = [
  {
    id: 'ch1-love',
    title: '初遇萌可王国',
    mokoName: '爱心萌可',
    mokoKey: 'col_01_爱心萌可_render',
    emoji: '💗',
    gradient: 'from-moko-pink to-moko-rose',
    scene: '第一集 · 皇室萌可',
    module: { subject: 'chinese', key: 'characters' },
    paragraphs: [
      '程程推开一扇闪闪发光的门，来到了神奇的萌可王国。',
      '一朵粉色的小云飘过来，原来是爱心萌可！她举着爱心镜子说：「啾~ 欢迎你，我们一起用爱心光波，认字读诗吧！」',
      '爱心萌可把镜子轻轻一照，程程就学会了好多好多的字。',
    ],
    tip: '语文里藏着好多字宝宝，和爱心萌可一起去找它们吧！',
    quiz: {
      q: '爱心萌可用什么本领，帮程程认字读书呀？',
      options: ['爱心光波', '勇气相机', '甜心铃铛', '万能钥匙'],
      answer: 0,
      type: 'recall',
    },
  },
  {
    id: 'ch2-courage',
    title: '勇气数学大冒险',
    mokoName: '正正萌可',
    mokoKey: 'col_01_正正萌可_render',
    emoji: '💪',
    gradient: 'from-moko-blue to-moko-cyan',
    scene: '第二集 · 皇室萌可',
    module: { subject: 'math', key: 'count' },
    paragraphs: [
      '爱心萌可带着程程来到一片数字森林，正正萌可正举着勇气相机等大家。',
      '「哈哈，无所畏惧！」正正萌可说，「加加减减一点都不可怕，我们一起把数字打败！」',
      '程程跟着正正萌可数呀算呀，越来越勇敢了。',
    ],
    tip: '数学就像闯关游戏，算对一步就前进一格！',
    quiz: {
      q: '程程在数字森林里看见 3 棵苹果树，每棵树上有 4 个苹果。正正萌可问：一共有几个苹果？',
      options: ['7', '12', '9', '10'],
      answer: 1,
      type: 'math',
    },
  },
  {
    id: 'ch3-sing',
    title: '唱唱的英语歌',
    mokoName: '唱唱萌可',
    mokoKey: 'col_01_唱唱萌可_render',
    emoji: '🎵',
    gradient: 'from-moko-yellow to-moko-gold',
    scene: '第三集 · 皇室萌可',
    module: { subject: 'english', key: 'letters' },
    paragraphs: [
      '森林尽头的舞台上，唱唱萌可摇着甜心铃铛唱起了歌。',
      '「啦啦啦，唱给世界听！」唱唱萌可用歌声教程程念出了一个个英文字母和单词。',
      '程程跟着哼唱，发现英语原来这么好听。',
    ],
    tip: '把单词唱成歌，记起来就轻松多啦！',
    quiz: {
      q: '唱唱萌可教程程的单词 "apple" 里，第一个字母发什么音？',
      options: ['/æ/ (啊)', '/e/ (额)', '/i/ (依)', '/o/ (哦)'],
      answer: 0,
      type: 'english',
    },
  },
  {
    id: 'ch4-mermaid',
    title: '钥匙秘境的人鱼',
    mokoName: '人鱼萌可',
    mokoKey: 'col_04_人鱼萌可_render',
    emoji: '🧜',
    gradient: 'from-moko-violet to-moko-purple',
    scene: '第四集 · 钥匙萌可',
    paragraphs: [
      '前方出现一座发光的水下秘境，钥匙萌可把万能钥匙交给了程程。',
      '人鱼萌可在水里转了个圈：「想知道宝盒里的秘密？先解开知识谜题吧！」',
      '程程用钥匙打开了一扇扇门，学到了好多新知识。',
    ],
    tip: '每一个「为什么」，都是一把打开知识的小钥匙。',
    quiz: {
      q: '人鱼萌可守护的宝盒有 3 把锁，每把锁需要 2 把钥匙才能打开。程程一共需要几把钥匙？',
      options: ['5', '6', '4', '3'],
      answer: 1,
      type: 'math',
    },
  },
  {
    id: 'ch5-share',
    title: '宝石矿洞的分享',
    mokoName: '分享萌可',
    mokoKey: 'col_03_分享萌可_render',
    emoji: '💎',
    gradient: 'from-moko-purple to-moko-violet',
    scene: '第五集 · 闪亮宝石萌可',
    paragraphs: [
      '萌可王国深处是亮晶晶的宝石矿洞，分享萌可捧着一颗闪亮宝石迎接程程。',
      '「分享最快乐啦！」分享萌可把宝石分成两半，一半给程程，一半留给朋友。',
      '程程明白了，好的东西要和别人一起分享才更闪亮。',
    ],
    tip: '会分享的小朋友，身边总有许多好朋友。',
    quiz: {
      q: '分享萌可有 8 颗宝石，她想平均分给 4 个朋友，每个朋友能分到几颗？',
      options: ['1', '2', '3', '4'],
      answer: 1,
      type: 'math',
    },
  },
  {
    id: 'ch6-cotton',
    title: '甜甜圈工厂',
    mokoName: '棉花糖萌可',
    mokoKey: 'col_05_棉花糖萌可_render',
    emoji: '🍬',
    gradient: 'from-moko-pink to-moko-rose',
    scene: '第六集 · 魔法甜心萌可',
    paragraphs: [
      '一阵甜甜的香味飘来，棉花糖萌可在甜甜圈工厂门口招手。',
      '「软软的，甜甜的！」她递给程程一个棉花糖，「吃点点心，再继续学习也不迟哦。」',
      '程程在甜甜的梦里，把学过的字和数都复习了一遍。',
    ],
    tip: '学累了就休息一下，像棉花糖一样软软地放松～',
    quiz: {
      q: '棉花糖萌可做了 15 个棉花糖，送给程程 6 个，又送给朋友 4 个，自己还剩几个？',
      options: ['5', '6', '7', '4'],
      answer: 0,
      type: 'math',
    },
  },
  {
    id: 'ch7-kiss',
    title: '流星之夜',
    mokoName: '亲亲萌可',
    mokoKey: 'col_06_亲亲萌可_render',
    emoji: '☄️',
    gradient: 'from-moko-cyan to-moko-blue',
    scene: '第七集 · 闪耀流星萌可',
    paragraphs: [
      '夜晚降临，亲亲萌可指着天空：「快看，流星来啦！」',
      '一颗流星划过，亲亲萌可说：「快许个愿吧——认真学习的愿望，一定会实现！」',
      '程程闭上眼睛许愿：希望明天也能和萌可们一起学习。',
    ],
    tip: '对着流星许个愿，然后一步一步去实现它。',
    quiz: {
      q: '亲亲萌可和程程一起看流星，看见 3 颗流星，每颗流星许 1 个愿，一共许了几个愿？',
      options: ['2', '3', '4', '5'],
      answer: 1,
      type: 'math',
    },
  },
  {
    id: 'ch8-moon',
    title: '月光公主',
    mokoName: '月光萌可',
    mokoKey: 'col_01_月光萌可_render',
    emoji: '🌙',
    gradient: 'from-moko-violet to-moko-blue',
    scene: '第八集 · 皇室萌可',
    paragraphs: [
      '月光洒在城堡的尖顶上，月光萌可戴着月光皇冠出现了。',
      '「月光之下，数到一百！」她拉着程程的手，一起数着天上的小星星。',
      '数着数着，程程觉得夜晚也变得温柔又安心。',
    ],
    tip: '睡不着的时候，就和月光萌可一起数星星吧。',
    quiz: {
      q: '月光萌可和程程数星星，先数了 27 颗，又数了 38 颗，一共数了几颗？',
      options: ['55', '65', '54', '66'],
      answer: 1,
      type: 'math',
    },
  },
  {
    id: 'ch9-lucky',
    title: '传奇的约定',
    mokoName: '幸运萌可',
    mokoKey: 'col_10_幸运萌可_render',
    emoji: '🍀',
    gradient: 'from-moko-gold to-moko-yellow',
    scene: '第九集 · 传奇萌可',
    paragraphs: [
      '故事的尽头，一道幸运的金光落下，幸运萌可笑眯眯地出现。',
      '「你一路勇敢地学到了这里，真了不起！」幸运萌可把四叶草递给程程，「这是我们的约定——以后也要天天和萌可一起学习哦。」',
      '程程把四叶草收好，萌可王国响起了庆祝的歌声。',
    ],
    tip: '你已经捕捉了好多萌可！打开图鉴，看看谁在等你回家～',
    quiz: {
      q: '幸运萌可送程程一株四叶草，四叶草有 4 片叶子。如果有 5 株这样的四叶草，一共有几片叶子？',
      options: ['15', '20', '25', '10'],
      answer: 1,
      type: 'math',
    },
  },
];

/** 主线登场的核心萌可名字（其余图鉴萌可自动生成「图鉴远征」章节） */
export const HERO_NAMES = new Set(HERO_CHAPTERS.map((c) => c.mokoName));

// 主线 9 集的题做确定性洗牌，让正确选项位置每次都不同（但仍可答对）
const HERO_CHAPTERS_Q = HERO_CHAPTERS.map((c) =>
  c.quiz ? { ...c, quiz: shuffleQuiz(c.quiz, c.id) } : c
);

/* ------------------------------------------------------------------ *
 * 「图鉴远征」——把图鉴里其余的萌可都做进剧情
 * 每份图鉴萌可自动生成一集，按系列顺序排列，捕捉它即可入驻城堡。
 * 这样「看完所有剧情」=「集齐整个图鉴」。
 * ------------------------------------------------------------------ */

// 确定性洗牌：用章节 key 当种子，保证服务端校验与孩子端渲染的选项顺序完全一致
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function seededShuffle<T>(arr: T[], seed: number): T[] {
  const a = arr.slice();
  let s = seed >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 确定性伪随机数工厂（LCG）：由固定种子派生一串在 [0,1) 间的"随机"数。
// 用于自动章节的学科出题，保证前端渲染与服务端校验拿到同一道题、同一选项顺序。
function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
// 在 [min, max]（含）内取一个确定性随机整数；n > 1 时均匀分布，n <= 1 恒返回 min。
function seededInt(rng: () => number, min: number, max: number): number {
  const n = max - min + 1;
  return n > 1 ? min + Math.floor(rng() * n) : min;
}

// 对题目选项做确定性洗牌，避免正确项总在 A（孩子会瞎猜第一个）；种子来自章节 id，保证服务端/客户端一致
function shuffleQuiz(q: StoryQuiz, seedStr: string): StoryQuiz {
  const opts = seededShuffle(q.options, hashStr(seedStr));
  return { q: q.q, options: opts, answer: opts.indexOf(q.options[q.answer]) };
}

// 给图鉴远征章节自动出一道题：根据分类生成不同类型的题目。
// childId 可选：传入时混入种子——多娃家庭里每个孩子遇到**不同的题**
//（防止二宝照抄大宝背好的答案）；不传保持全局题（向后兼容既有调用方）。
function buildAutoQuiz(m: MokoChar, childId?: number): StoryQuiz {
  const seed =
    childId != null ? (hashStr(m.key) ^ Math.imul(childId, 0x9e3779b1)) >>> 0 : hashStr(m.key);
  const rng = seededRng(seed);

  // 结合萌可主题物出题，让应用题贴合当前捕捉的萌可
  const ITEM: Record<string, string> = {
    royal: '魔法星星',
    guide: '小星星',
    mo: '魔方块',
    key: '金钥匙',
    jewel: '宝石',
    sweetie: '小甜点',
    star: '流星',
    princess: '小皇冠',
    prince: '小宝剑',
    villain: '恶作剧',
    legend: '幸运星',
  };
  const item = ITEM[m.category] ?? '小星星';

  // 挖 1/6 的概率出一道「找萌可」识别题，给低龄孩子留点轻松的题
  if (seededInt(rng, 0, 5) === 0) {
    const pool = mokoCollection.map((x) => x.name).filter((n) => n !== m.name);
    const distractors = seededShuffle(pool, seed).slice(0, 3);
    const options = seededShuffle([m.name, ...distractors], seed ^ 0x9e3779b9);
    return {
      q: `这一集，程程遇到了哪只${CAT_LABEL[m.category] ?? '萌可'}？`,
      options,
      answer: options.indexOf(m.name),
      type: 'identify',
    };
  }

  // ---- 确定性数学应用题：加 / 减 / 乘法表 / 比大小（一年级难度，可适当加大） ----
  const kind = seededInt(rng, 0, 3); // 0 加 / 1 减 / 2 乘法表 / 3 比大小
  let a = 0,
    b = 0,
    ans = 0,
    q = '',
    explain = '';

  if (kind === 0) {
    // 两位数加法（不进位偏多，结果 ≤ 50）
    a = seededInt(rng, 10, 25);
    b = seededInt(rng, 5, 25);
    ans = a + b;
    q = `${m.name}有 ${a} 个${item}，又得到 ${b} 个，一共有多少个${item}？`;
    explain = `${a} + ${b} = ${ans}`;
  } else if (kind === 1) {
    // 两位数减法（结果为正，孩子未学负数）
    a = seededInt(rng, 20, 50);
    b = seededInt(rng, 5, a - 1);
    ans = a - b;
    q = `${m.name}有 ${a} 个${item}，送给程程 ${b} 个，还剩多少个${item}？`;
    explain = `${a} − ${b} = ${ans}`;
  } else if (kind === 2) {
    // 乘法口诀表（2~5 的小九九，力所能及）
    a = seededInt(rng, 2, 5);
    b = seededInt(rng, 2, 5);
    ans = a * b;
    q = `${m.name}把${item}摆了 ${a} 排，每排 ${b} 个，一共多少个？`;
    explain = `${a} × ${b} = ${ans}`;
  } else {
    // 比大小：两位数比较
    let first: number, second: number;
    do {
      first = seededInt(rng, 10, 50);
      second = seededInt(rng, 10, 50);
    } while (first === second);
    ans = first > second ? first : second;
    q = `${m.name}捡到两个数：${first} 和 ${second}，哪个更大？`;
    explain = first > second ? `${first} > ${second}` : `${second} > ${first}`;
  }

  // 确定性生成 4 个不含负数的选项（答案 + 3 个干扰值），并打乱顺序
  const set = new Set<number>([ans]);
  let guard = 0;
  while (set.size < 4 && guard++ < 40) {
    const d = ans + seededInt(rng, -8, 8);
    if (d >= 0) set.add(d);
  }
  const optionNums = shuffledNums([...set], rng);
  const options = optionNums.map(String);
  return { q, options, answer: options.indexOf(String(ans)), type: 'math', explain };
}

// 确定性打乱数字数组（避免正确项总在固定位置）
function shuffledNums(nums: number[], rng: () => number): number[] {
  const a = nums.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = seededInt(rng, 0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildAutoChapter(m: MokoChar, idx: number): StoryChapter {
  const cat = m.category;
  const label = CAT_LABEL[cat] ?? '萌可';
  const titles = CAT_TITLE[cat] ?? ['奇遇'];
  const title = titles[idx % titles.length];
  const theme = CAT_THEME[cat] ?? '快乐学习';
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
    paragraphs: [
      `萌可王国又迎来了一位新朋友——${m.name}！`,
      `${m.name}笑眯眯地说：「${m.line}」程程跟着${m.name}一起${theme}，学到了不少新本领。`,
    ],
    tip,
    quiz: buildAutoQuiz(m),
  };
}

export const autoChapters: StoryChapter[] = mokoCollection
  .filter((m) => !HERO_NAMES.has(m.name))
  .map((m, i) => buildAutoChapter(m, i));

/**
 * 萌可剧情：先走 9 集「主线」，再进入「图鉴远征」——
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

export const storySummaries: StorySummary[] = storyChapters.map((c) => ({
  id: c.id,
  title: c.title,
  mokoName: c.mokoName,
  mokoKey: c.mokoKey,
  emoji: c.emoji,
  gradient: c.gradient,
  scene: c.scene,
  module: c.module,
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
