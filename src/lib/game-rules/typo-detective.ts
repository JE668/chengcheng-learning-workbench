// 错别字侦探：GA 风格 investigation 小游戏。
// 每一「案」是一句小学低年级常见的错别字：先在句子里圈出错字，再从候选字里挑出正确的那个。
// 纯函数、无 DOM、无随机源（随机只来自传入的 seed），方便服务端重放校验。
import { makeRng } from '@/lib/ga-engine';

export interface TypoEntry {
  id: string;
  /** 正确句子 */
  text: string;
  /** 正确字在句中的下标 */
  wrongIndex: number;
  /** 孩子写的错字 */
  typo: string;
  /** 三个干扰候选（形近 / 同音），不含正确字 */
  distractors: [string, string, string];
  /** 侦探笔记：为什么错 */
  tip: string;
  level: 1 | 2 | 3;
}

export interface TypoLevel {
  name: string;
  title: string;
  tag: string;
  goal: number;
  magnifiers: number;
}

export const TYPO_LEVELS: TypoLevel[] = [
  { name: '学徒', title: '街角侦探社', tag: '6 件案子 · 4 次放大镜', goal: 6, magnifiers: 4 },
  { name: '伙计', title: '城东侦探社', tag: '8 件案子 · 4 次放大镜', goal: 8, magnifiers: 4 },
  { name: '店长', title: '总侦探所', tag: '10 件案子 · 3 次放大镜', goal: 10, magnifiers: 3 },
];

export const TYPO_BASE_SCORE = 12;
export const TYPO_STREAK_BONUS = 2;
export const TYPO_PERFECT_BONUS = 8;
export const TYPO_WIN_MAG_BONUS = 10;
export const MAX_TYPO_ACTIONS = 200;

export function normalizeTypoLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level) || 1);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return 2;
}

export function typoLevelConfig(level?: number): TypoLevel {
  return TYPO_LEVELS[normalizeTypoLevel(level) - 1];
}

export const TYPOS: TypoEntry[] = [
  {
    id: 'typo-01',
    text: '小鸟在树上唱歌。',
    wrongIndex: 0,
    typo: '乌',
    distractors: ['马', '岛', '鸣'],
    tip: '「鸟」最后一笔是一点；「乌」少一点，说的是黑色。',
    level: 1,
  },
  {
    id: 'typo-02',
    text: '我会自己穿衣。',
    wrongIndex: 2,
    typo: '已',
    distractors: ['巳', '记', '纪'],
    tip: '「自己」的「己」不出头；「已」出头，说的是已经。',
    level: 1,
  },
  {
    id: 'typo-03',
    text: '小明在教室里读书。',
    wrongIndex: 2,
    typo: '再',
    distractors: ['载', '栽', '哉'],
    tip: '表示地点用「在」；「再」是又一次。',
    level: 1,
  },
  {
    id: 'typo-04',
    text: '周末我们去看电影。',
    wrongIndex: 1,
    typo: '未',
    distractors: ['抹', '妹', '沫'],
    tip: '「周末」是一周的最后；「未」是还没有，第一横比「末」短。',
    level: 1,
  },
  {
    id: 'typo-05',
    text: '天上的白云像棉花。',
    wrongIndex: 3,
    typo: '自',
    distractors: ['百', '日', '目'],
    tip: '「白」里面是一横；「自」里面是「目」。',
    level: 1,
  },
  {
    id: 'typo-06',
    text: '田里长着禾苗。',
    wrongIndex: 3,
    typo: '木',
    distractors: ['米', '未', '本'],
    tip: '庄稼用「禾」，头顶多一撇。',
    level: 1,
  },
  {
    id: 'typo-07',
    text: '弟弟有一双大眼睛。',
    wrongIndex: 5,
    typo: '晴',
    distractors: ['清', '情', '请'],
    tip: '眼睛是「目」字旁；「晴」是日字旁，说的是天气。',
    level: 1,
  },
  {
    id: 'typo-08',
    text: '妈妈买了一个西瓜。',
    wrongIndex: 4,
    typo: '爪',
    distractors: ['爬', '抓', '孤'],
    tip: '「瓜」中间是一点；「爪」是爪子的爪。',
    level: 1,
  },
  {
    id: 'typo-09',
    text: '我很喜欢读书。',
    wrongIndex: 4,
    typo: '续',
    distractors: ['犊', '卖', '赎'],
    tip: '读书用言字旁的「读」；「续」是继续。',
    level: 1,
  },
  {
    id: 'typo-10',
    text: '请你坐下来。',
    wrongIndex: 2,
    typo: '座',
    distractors: ['做', '作', '唑'],
    tip: '「坐」是动作，两个人坐在土上；「座」是座位。',
    level: 1,
  },
  {
    id: 'typo-11',
    text: '太阳出来了，天气真暖。',
    wrongIndex: 0,
    typo: '大',
    distractors: ['犬', '天', '夫'],
    tip: '「太」比「大」多一点。',
    level: 1,
  },
  {
    id: 'typo-12',
    text: '小河里的水很清。',
    wrongIndex: 6,
    typo: '青',
    distractors: ['晴', '请', '情'],
    tip: '水清是三点水旁。',
    level: 1,
  },
  {
    id: 'typo-13',
    text: '他把书放进了书包里。',
    wrongIndex: 5,
    typo: '近',
    distractors: ['尽', '劲', '禁'],
    tip: '走进是走之底的「进」；「近」说的是距离近。',
    level: 2,
  },
  {
    id: 'typo-14',
    text: '老师的教诲我记住了。',
    wrongIndex: 3,
    typo: '悔',
    distractors: ['海', '梅', '莓'],
    tip: '言字旁的「诲」是教导；「悔」是竖心旁，后悔。',
    level: 2,
  },
  {
    id: 'typo-15',
    text: '我们要爱护环境。',
    wrongIndex: 6,
    typo: '景',
    distractors: ['竟', '镜', '静'],
    tip: '「环境」的「境」是提土旁，说的是地方。',
    level: 2,
  },
  {
    id: 'typo-16',
    text: '他认真地完成了作业。',
    wrongIndex: 3,
    typo: '得',
    distractors: ['的', '底', '低'],
    tip: '「认真地做」用「地」，后面跟的是动作。',
    level: 2,
  },
  {
    id: 'typo-17',
    text: '秋天的树叶落下来了。',
    wrongIndex: 0,
    typo: '秒',
    distractors: ['私', '和', '利'],
    tip: '「秋」是禾字旁加火。',
    level: 2,
  },
  {
    id: 'typo-18',
    text: '同学们在操场上跑步。',
    wrongIndex: 5,
    typo: '扬',
    distractors: ['肠', '汤', '杨'],
    tip: '操场是提土旁；「扬」是提手旁，扬起。',
    level: 2,
  },
  {
    id: 'typo-19',
    text: '我已经做完作业了。',
    wrongIndex: 1,
    typo: '以',
    distractors: ['己', '巳', '似'],
    tip: '「已经」的「已」出头；「以」是以为。',
    level: 2,
  },
  {
    id: 'typo-20',
    text: '天空中飘着朵朵白云。',
    wrongIndex: 3,
    typo: '漂',
    distractors: ['票', '瓢', '镖'],
    tip: '随风动的是「飘」（风字旁）；「漂」是三点水，漂在水上。',
    level: 2,
  },
  {
    id: 'typo-21',
    text: '弟弟把玩具拆开了。',
    wrongIndex: 5,
    typo: '折',
    distractors: ['斥', '诉', '析'],
    tip: '「拆」是提手旁加斥；「折」是折断。',
    level: 2,
  },
  {
    id: 'typo-22',
    text: '春风吹绿了小草地。',
    wrongIndex: 0,
    typo: '秦',
    distractors: ['泰', '奏', '奉'],
    tip: '「春」下面是「日」；「秦」下面是「禾」。',
    level: 2,
  },
  {
    id: 'typo-23',
    text: '他严肃地说：「不许动！」',
    wrongIndex: 1,
    typo: '萧',
    distractors: ['啸', '素', '箫'],
    tip: '「严肃」的「肃」是书字旁；「萧」是草字头。',
    level: 3,
  },
  {
    id: 'typo-24',
    text: '春天的花朵竞相开放。',
    wrongIndex: 4,
    typo: '竟',
    distractors: ['镜', '境', '静'],
    tip: '「竞」下面是个「兄」，说的是竞争；「竟」是竟然。',
    level: 3,
  },
  {
    id: 'typo-25',
    text: '这次考试他终于及格了。',
    wrongIndex: 6,
    typo: '急',
    distractors: ['级', '极', '汲'],
    tip: '「及格」的「及」没有心字底；「急」是心里着急。',
    level: 3,
  },
  {
    id: 'typo-26',
    text: '妈妈把衣服叠得整整齐齐。',
    wrongIndex: 4,
    typo: '迭',
    distractors: ['碟', '蝶', '跌'],
    tip: '叠衣服的「叠」下面是「且」，一层压一层。',
    level: 3,
  },
  {
    id: 'typo-27',
    text: '他的建议得到大家赞同。',
    wrongIndex: 6,
    typo: '攒',
    distractors: ['钻', '占', '沾'],
    tip: '「赞同」的「赞」下面是「贝」，不是「手」。',
    level: 3,
  },
  {
    id: 'typo-28',
    text: '这件事必须马上处理。',
    wrongIndex: 3,
    typo: '需',
    distractors: ['续', '许', '旭'],
    tip: '「必须」的「须」是页字旁；「需」是需要。',
    level: 3,
  },
  {
    id: 'typo-29',
    text: '他勉强答应了我的请求。',
    wrongIndex: 1,
    typo: '免',
    distractors: ['棉', '绵', '缅'],
    tip: '「勉强」的「勉」有力字旁，说的是用力。',
    level: 3,
  },
  {
    id: 'typo-30',
    text: '我们应当珍惜时间。',
    wrongIndex: 4,
    typo: '借',
    distractors: ['错', '昔', '蜡'],
    tip: '「珍惜」的「惜」是竖心旁。',
    level: 3,
  },
  {
    id: 'typo-31',
    text: '操场上传来一阵欢呼声。',
    wrongIndex: 7,
    typo: '吹',
    distractors: ['炊', '欠', '欣'],
    tip: '「欢呼」的「欢」是又字旁加欠，说的是高兴。',
    level: 3,
  },
  {
    id: 'typo-32',
    text: '湖水清澈见底。',
    wrongIndex: 2,
    typo: '彻',
    distractors: ['撤', '辙', '澄'],
    tip: '「清澈」的「澈」是三点水；「彻」是双人旁，彻底。',
    level: 3,
  },
];

export function typoById(id: string): TypoEntry | undefined {
  return TYPOS.find((t) => t.id === id);
}

/** 把错字写进句子，得到孩子看到的那一句。 */
export function badText(entry: TypoEntry): string {
  return (
    entry.text.slice(0, entry.wrongIndex) + entry.typo + entry.text.slice(entry.wrongIndex + 1)
  );
}

export interface TypoRound {
  id: string;
  /** 孩子看到的错句 */
  text: string;
  chars: string[];
  /** 错字在错句里的下标 */
  wrongIndex: number;
  correct: string;
  options: string[];
  answerIndex: number;
  orderLine: string;
  tip: string;
}

export function typoOrderLine(index: number): string {
  return '第 ' + (index + 1) + ' 案：这份作业里藏着一个错别字，先用放大镜把它圈出来。';
}

export function buildTypoRun(seed: number, level?: number): TypoRound[] {
  const cfg = typoLevelConfig(level);
  const lv = normalizeTypoLevel(level);
  const rng = makeRng(seed >>> 0 || 1);
  const pool = TYPOS.filter((t) => t.level <= lv);
  const picked = rng.shuffle(pool.slice()).slice(0, Math.min(cfg.goal, pool.length));
  return picked.map((entry, index) => {
    const options = rng.shuffle([entry.text[entry.wrongIndex], ...entry.distractors]);
    const bad = badText(entry);
    return {
      id: entry.id,
      text: bad,
      chars: bad.split(''),
      wrongIndex: entry.wrongIndex,
      correct: entry.text[entry.wrongIndex],
      options,
      answerIndex: options.indexOf(entry.text[entry.wrongIndex]),
      orderLine: typoOrderLine(index),
      tip: entry.tip,
    };
  });
}
