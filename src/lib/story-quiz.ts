// 图鉴远征章节的「主题题库」：按萌可系列出题 + 按系列写正文。
// 纯函数、确定性（moko.key + childId 作种子），客户端取题与服务端校验同源。
import type { StoryQuiz } from './story';
import type { MokoChar } from './types';

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededShuffle<T>(arr: T[], seed: number): T[] {
  const a = arr.slice();
  let s = seed >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type Rng = () => number;

function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function int(rng: Rng, min: number, max: number): number {
  const n = max - min + 1;
  return n > 1 ? min + Math.floor(rng() * n) : min;
}

function pick<T>(rng: Rng, arr: readonly T[]): T {
  return arr[int(rng, 0, arr.length - 1)];
}

type Core = {
  q: string;
  options: string[];
  answer: string;
  type: StoryQuiz['type'];
  explain: string;
  tag: string;
};

/** 数值选项：正确答案 + 3 个不重复、不小于 min 的干扰数，顺序打乱 */
function numQuiz(
  make: (ans: number, opts: string[]) => Core,
  ans: number,
  rng: Rng,
  spread: number,
  min = 0
): StoryQuiz {
  const set = new Set<number>([ans]);
  let guard = 0;
  while (set.size < 4 && guard++ < 60) {
    const d = ans + int(rng, -spread, spread);
    if (d >= min && d !== ans) set.add(d);
  }
  // 极端情况（spread 太小）兜底补数
  let extra = ans + 1;
  while (set.size < 4) set.add(extra++);
  const nums = seededShuffle([...set], (rng() * 4294967296) >>> 0).map(String);
  const core = make(ans, nums);
  return { ...core, options: nums, answer: nums.indexOf(String(ans)) };
}

function textQuiz(
  q: string,
  correct: string,
  distractors: readonly string[],
  rng: Rng,
  type: StoryQuiz['type'],
  explain: string,
  tag: string
): StoryQuiz {
  const seen = new Set<string>([correct]);
  const opts = [correct];
  for (const d of distractors) {
    if (!seen.has(d)) {
      seen.add(d);
      opts.push(d);
    }
  }
  const shuffled = seededShuffle(opts, (rng() * 4294967296) >>> 0);
  return { q, options: shuffled, answer: shuffled.indexOf(correct), type, explain, tag };
}

function makeNum(q: string, type: StoryQuiz['type'], explain: string, tag: string) {
  return (ans: number, options: string[]): Core => ({
    q,
    options,
    answer: String(ans),
    type,
    explain,
    tag,
  });
}

/* ------------------------------------------------------------------ */
/* 各系列正文（3 句小故事：在哪里 + 一起做什么 + 学会了什么）           */
/* ------------------------------------------------------------------ */

const CAT_STORY: Record<string, [string, string, string]> = {
  royal: [
    '穿着小礼服，在皇宫的花园里朝程程招手。',
    '她带着程程认字、读诗，还教他和字宝宝有礼貌地打招呼。',
    '程程学会了几个新字，皇室萌可们一起为他鼓掌。',
  ],
  mo: [
    '转着魔方，从一道彩光里跳了出来。',
    '魔方转呀转，变出一个个有规律的图案，程程看得眼睛都不眨。',
    '程程发现，原来规律就藏在魔方一次次转动里。',
  ],
  key: [
    '举着一把金钥匙，守在一扇神秘的大门前。',
    '她说每一把锁都有自己的秘密，动动脑筋就能找到开锁的规律。',
    '程程想出了开锁的顺序，大门「咔哒」一声打开了。',
  ],
  jewel: [
    '在宝石矿洞里朝程程招手，身边堆满了闪亮的宝石。',
    '她拉着程程把宝石分一分、数一数，再平均分给在场的每个伙伴。',
    '每个人都拿到了宝石，也学会了新的数学本领。',
  ],
  sweetie: [
    '在甜甜圈工厂门口等程程，空气里都是香香的味道。',
    '她把刚出炉的点心分给大家，一边分一边和程程算还剩几个。',
    '分享让点心更甜，也让程程把加减法用得更顺手了。',
  ],
  star: [
    '坐在小山坡上，身边是一闪一闪的流星。',
    '流星一颗接一颗排成队，她带着程程两个两个、五个五个地数星星。',
    '程程数得又快又准，星星们都眨了眨眼睛为他喝彩。',
  ],
  princess: [
    '穿着舞裙，在花瓣铺成的大厅里转了个圈。',
    '她一边翩翩起舞，一边教程程把词语说完整、把量词用对。',
    '程程的句子说得又美又准，像一支优雅的小舞曲。',
  ],
  prince: [
    '披着小披风，正在城堡门口巡逻。',
    '他带着程程把难题当成小怪兽，一步一步算清楚、算明白。',
    '程程勇敢地算出了答案，王子朝他竖起大拇指。',
  ],
  villain: [
    '从门后探出头来，想和程程开个小玩笑。',
    '它把数字和图形故意弄乱，考考程程能不能找出其中的规律。',
    '程程一眼看穿了它的鬼点子，调皮鬼只好不服气地认输。',
  ],
  legend: [
    '乘着一道金光落下来，手里举着一株四叶草。',
    '传说中幸运只喜欢爱动脑的孩子，她给程程出了一道小小挑战。',
    '程程认真想一想、算一算，奇迹真的出现啦！',
  ],
  guide: [
    '举着爱心魔杖，为程程照亮前进的路。',
    '她带着程程看方向、排顺序，一步一步解开路上的小谜题。',
    '跟着引导萌可，程程顺利找到了正确的路。',
  ],
};

const DEFAULT_STORY: [string, string, string] = [
  '从彩光里跳出来，笑眯眯地朝程程招手。',
  '她带着程程一起读故事、想问题，把新本领装进了小脑袋。',
  '程程认真动脑，顺利解开了这一集的小挑战。',
];

/** 按系列生成的正文段落（3 句，名字与口头禅来自图鉴数据） */
export function buildAutoStory(m: MokoChar): { paragraphs: string[] } {
  const tpl = CAT_STORY[m.category] ?? DEFAULT_STORY;
  return {
    paragraphs: [m.name + tpl[0], '「' + m.line + '」' + tpl[1], tpl[2]],
  };
}

/* ------------------------------------------------------------------ */
/* 各系列题库                                                         */
/* ------------------------------------------------------------------ */

type Gen = (name: string, rng: Rng) => StoryQuiz;

// —— 皇室萌可：语文（偏旁 / 反义词 / 古诗接句） ——
const RADICALS: [string, string, string[]][] = [
  ['河', '氵', ['艹', '木', '讠']],
  ['花', '艹', ['氵', '亻', '火']],
  ['猫', '犭', ['木', '艹', '虫']],
  ['说', '讠', ['氵', '亻', '足']],
  ['宝', '宀', ['艹', '氵', '女']],
  ['灯', '火', ['木', '艹', '氵']],
  ['跑', '足', ['氵', '木', '讠']],
  ['树', '木', ['艹', '氵', '火']],
  ['妈', '女', ['亻', '艹', '木']],
];
const ANTONYMS: [string, string][] = [
  ['大', '小'],
  ['上', '下'],
  ['多', '少'],
  ['黑', '白'],
  ['开', '关'],
  ['远', '近'],
  ['高', '低'],
  ['冷', '热'],
  ['前', '后'],
  ['快', '慢'],
  ['早', '晚'],
  ['里', '外'],
];
const POEMS: { first: string; next: string; others: string[] }[] = [
  { first: '床前明月光', next: '疑是地上霜', others: ['举头望明月', '春眠不觉晓', '白日依山尽'] },
  { first: '春眠不觉晓', next: '处处闻啼鸟', others: ['夜来风雨声', '花落知多少', '曲项向天歌'] },
  { first: '白日依山尽', next: '黄河入海流', others: ['欲穷千里目', '更上一层楼', '汗滴禾下土'] },
  { first: '锄禾日当午', next: '汗滴禾下土', others: ['谁知盘中餐', '粒粒皆辛苦', '曲项向天歌'] },
];

const genRoyal: Gen[] = [
  (name, rng) => {
    const [char, radical, decoys] = pick(rng, RADICALS);
    return textQuiz(
      name + '指着字宝宝「' + char + '」问：它的偏旁是哪一个？',
      radical,
      decoys,
      rng,
      'chinese',
      '「' + char + '」的偏旁是「' + radical + '」。',
      '偏旁部首'
    );
  },
  (name, rng) => {
    const [w, a] = pick(rng, ANTONYMS);
    const wrong = seededShuffle(
      ANTONYMS.filter((p) => p[1] !== a && p[0] !== w).map((p) => p[1]),
      (rng() * 4294967296) >>> 0
    ).slice(0, 3);
    return textQuiz(
      name + '和你玩反义词游戏：「' + w + '」的反义词是哪个？',
      a,
      wrong,
      rng,
      'chinese',
      '「' + w + '」和「' + a + '」是一对反义词。',
      '反义词'
    );
  },
  (name, rng) => {
    const p = pick(rng, POEMS);
    return textQuiz(
      name + '摇头晃脑地念诗：「' + p.first + '，____。」下一句是什么？',
      p.next,
      p.others,
      rng,
      'chinese',
      p.first + '，' + p.next + '。',
      '古诗接句'
    );
  },
];

// —— 通用数值题型 ——
function patternGen(emojiThing: string, tag: string, lead: string): Gen {
  return (name, rng) => {
    const step = pick(rng, [2, 3, 4, 5, 10]);
    const start = int(rng, 1, 9);
    const seq = [start, start + step, start + 2 * step, start + 3 * step];
    const ans = start + 4 * step;
    const q =
      lead.replace('{n}', name).replace('{thing}', emojiThing) +
      '：' +
      seq.join('、') +
      '、（ ）。括号里应该填几？';
    return numQuiz(
      makeNum(
        q,
        'math',
        [...seq.map(String), String(ans)].join('、') + '，每次多 ' + step + '。',
        tag
      ),
      ans,
      rng,
      step,
      0
    );
  };
}

function mulGen(q: string): Gen {
  return (name, rng) => {
    const a = int(rng, 2, 5);
    const b = int(rng, 2, 6);
    const ans = a * b;
    const text = q.replace('{n}', name).replace('{a}', String(a)).replace('{b}', String(b));
    return numQuiz(
      makeNum(text, 'math', a + ' × ' + b + ' = ' + ans + '。', '表内乘法'),
      ans,
      rng,
      8,
      0
    );
  };
}

function addSubGen(kind: 'carry' | 'borrow', addLead: string, subLead: string, thing: string): Gen {
  return (name, rng) => {
    if (kind === 'carry') {
      const a = int(rng, 5, 9);
      const b = int(rng, 10 - a, 9);
      const ans = a + b;
      const q = addLead
        .replace('{n}', name)
        .replace('{a}', String(a))
        .replace('{b}', String(b))
        .replace('{thing}', thing);
      return numQuiz(
        makeNum(q, 'math', a + ' + ' + b + ' = ' + ans + '。', '20以内进位加'),
        ans,
        rng,
        6,
        0
      );
    }
    const ones = int(rng, 1, 8);
    const a = 10 + ones;
    const b = int(rng, ones + 1, 9);
    const ans = a - b;
    const q = subLead
      .replace('{n}', name)
      .replace('{a}', String(a))
      .replace('{b}', String(b))
      .replace('{thing}', thing);
    return numQuiz(
      makeNum(q, 'math', a + ' − ' + b + ' = ' + ans + '。', '20以内退位减'),
      ans,
      rng,
      6,
      0
    );
  };
}

function twoDigitAdd(
  name: string,
  rng: Rng,
  a: number,
  b: number,
  q: string,
  thing: string
): StoryQuiz {
  const ans = a + b;
  const carry = (a % 10) + (b % 10) >= 10;
  const tag = carry ? '两位数进位加' : '两位数不进位加';
  const text = q
    .replace('{n}', name)
    .replace('{a}', String(a))
    .replace('{b}', String(b))
    .replace('{thing}', thing);
  return numQuiz(makeNum(text, 'math', a + ' + ' + b + ' = ' + ans + '。', tag), ans, rng, 9, 0);
}

function twoDigitSumGen(
  addLead: string,
  thing: string,
  amin: number,
  amax: number,
  bmin: number,
  bmax: number
): Gen {
  return (name, rng) => {
    const a = int(rng, amin, amax);
    const b = int(rng, bmin, bmax);
    return twoDigitAdd(name, rng, a, b, addLead, thing);
  };
}

// —— 魔方萌可 ——
const genMo: Gen[] = [
  patternGen('魔方', '找规律', '{n}转了一下{thing}，颜色排成了有规律的一行'),
  mulGen('{n}用魔方块搭城堡，每层用 {a} 块，搭了 {b} 层，一共用了多少块？'),
  addSubGen(
    'carry',
    '{n}的魔法杖上原来有 {a} 颗星星，又亮起 {b} 颗，一共有多少颗{thing}？',
    '{n}的魔法袋里有 {a} 颗糖，变魔术用掉了 {b} 颗，还剩多少颗{thing}？',
    '星星'
  ),
];

// —— 钥匙萌可 ——
const KEY_NAMES = ['金钥匙', '银钥匙', '铜钥匙'];
const genKey: Gen[] = [
  (name, rng) => {
    const orderNames = seededShuffle(KEY_NAMES, (rng() * 4294967296) >>> 0);
    const ask = pick(rng, ['longest', 'shortest', 'middle'] as const);
    const correct =
      ask === 'longest' ? orderNames[0] : ask === 'shortest' ? orderNames[2] : orderNames[1];
    const askText =
      ask === 'longest'
        ? '哪一把最长？'
        : ask === 'shortest'
          ? '哪一把最短？'
          : '哪一把不长也不短？';
    const q =
      name +
      '说：「' +
      orderNames[0] +
      '比' +
      orderNames[1] +
      '长，' +
      orderNames[1] +
      '比' +
      orderNames[2] +
      '长。」' +
      askText;
    return textQuiz(
      q,
      correct,
      [...KEY_NAMES.filter((k) => k !== correct), '一样长'],
      rng,
      'logic',
      orderNames.join(' > ') + '（从长到短）。',
      '推理比较'
    );
  },
  (name, rng) => {
    const a = int(rng, 2, 5);
    const b = int(rng, 2, 6);
    const ans = a * b;
    const q =
      '一把锁要 ' +
      a +
      ' 把钥匙才能打开，' +
      name +
      '面前有 ' +
      b +
      ' 把这样的锁，一共要多少把钥匙？';
    return numQuiz(
      makeNum(q, 'math', a + ' × ' + b + ' = ' + ans + '。', '表内乘法'),
      ans,
      rng,
      8,
      0
    );
  },
];

// —— 闪亮宝石萌可 ——
const genJewel: Gen[] = [
  twoDigitSumGen(
    '{n}的宝箱里原来有 {a} 颗宝石，今天又捡到 {b} 颗，现在一共有多少颗{thing}？',
    '宝石',
    11,
    45,
    5,
    29
  ),
  (name, rng) => {
    const k = int(rng, 2, 4);
    const each = int(rng, 2, 6);
    const total = k * each;
    const q = name + '把 ' + total + ' 颗宝石平均分给 ' + k + ' 个小伙伴，每个小伙伴分到几颗宝石？';
    return numQuiz(
      makeNum(q, 'math', total + ' ÷ ' + k + ' = ' + each + '。', '平均分'),
      each,
      rng,
      4,
      1
    );
  },
  (name, rng) => {
    const a = int(rng, 8, 20);
    const b = int(rng, 2, a - 1);
    const ans = a - b;
    const q =
      '红宝石有 ' + a + ' 颗，蓝宝石有 ' + b + ' 颗，' + name + '问：红宝石比蓝宝石多几颗？';
    return numQuiz(
      makeNum(q, 'math', a + ' − ' + b + ' = ' + ans + '。', '求相差'),
      ans,
      rng,
      6,
      0
    );
  },
];

// —— 魔法甜心萌可 ——
const genSweetie: Gen[] = [
  (name, rng) => {
    const a = int(rng, 12, 20);
    const b = int(rng, 2, 5);
    const c = int(rng, 2, Math.min(5, a - b - 1));
    const ans = a - b - c;
    const q =
      name + '烤了 ' + a + ' 个蛋挞，先送给程程 ' + b + ' 个，又送给朋友 ' + c + ' 个，还剩几个？';
    return numQuiz(
      makeNum(q, 'math', a + ' − ' + b + ' − ' + c + ' = ' + ans + '。', '连减'),
      ans,
      rng,
      5,
      0
    );
  },
  mulGen('每个盒子装 {a} 块小蛋糕，{n}拿来 {b} 盒，一共有多少块小蛋糕？'),
];

// —— 闪耀流星萌可 ——
const genStar: Gen[] = [
  (name, rng) => {
    const step = pick(rng, [2, 5]);
    const seq = [step, step * 2, step * 3, step * 4];
    const ans = step * 5;
    const q = name + '带程程数流星：「' + seq.join('、') + '、（ ）」下一个数是多少？';
    return numQuiz(
      makeNum(
        q,
        'math',
        '每次多 ' + step + '，所以是 ' + ans + '。',
        step === 5 ? '5个5个数' : '2个2个数'
      ),
      ans,
      rng,
      5,
      0
    );
  },
  twoDigitSumGen(
    '夜空东边有 {a} 颗星星，西边有 {b} 颗星星，一共有多少颗{thing}？',
    '星星',
    12,
    38,
    5,
    26
  ),
  (name, rng) => {
    const nums = new Set<number>();
    while (nums.size < 4) nums.add(int(rng, 11, 99));
    const list = [...nums];
    const max = Math.max(...list);
    const opts = seededShuffle(list.map(String), (rng() * 4294967296) >>> 0);
    return {
      q: name + '指了四颗流星，上面的数分别是 ' + list.join('、') + '。哪个数最大？',
      options: opts,
      answer: opts.indexOf(String(max)),
      type: 'math',
      explain: '最大的数是 ' + max + '。',
      tag: '比大小',
    };
  },
];

// —— 闪亮公主萌可 ——
const MEASURES: { phrase: string; ans: string; opts: string[] }[] = [
  { phrase: '一（ ）鲜花', ans: '朵', opts: ['朵', '条', '只', '座'] },
  { phrase: '一（ ）小鱼', ans: '条', opts: ['条', '朵', '只', '座'] },
  { phrase: '一（ ）小鸟', ans: '只', opts: ['只', '条', '朵', '座'] },
  { phrase: '一（ ）高山', ans: '座', opts: ['座', '朵', '条', '只'] },
  { phrase: '一（ ）树叶', ans: '片', opts: ['片', '朵', '只', '座'] },
  { phrase: '一（ ）雨伞', ans: '把', opts: ['把', '朵', '条', '只'] },
];
const COLLOCATIONS: { adj: string; ans: string; wrong: string[] }[] = [
  { adj: '白白的', ans: '云朵', wrong: ['小草', '太阳', '番茄'] },
  { adj: '绿绿的', ans: '小草', wrong: ['云朵', '苹果', '太阳'] },
  { adj: '红红的', ans: '苹果', wrong: ['云朵', '小草', '月亮'] },
  { adj: '闪闪的', ans: '星星', wrong: ['桌子', '铅笔', '石头'] },
];
const genPrincess: Gen[] = [
  (name, rng) => {
    const m = pick(rng, MEASURES);
    return textQuiz(
      name + '在练习说量词：' + m.phrase + '，括号里应该填什么？',
      m.ans,
      m.opts.filter((o) => o !== m.ans),
      rng,
      'chinese',
      '可以这样读：' + m.phrase.replace('（ ）', m.ans) + '。',
      '量词'
    );
  },
  (name, rng) => {
    const c = pick(rng, COLLOCATIONS);
    return textQuiz(
      name + '教程程把词语搭配得漂漂亮亮：' + c.adj + '（ ），括号里选哪个最合适？',
      c.ans,
      c.wrong,
      rng,
      'chinese',
      c.adj + c.ans + '，读起来真顺口。',
      '词语搭配'
    );
  },
];

// —— 王子萌可 ——
const genPrince: Gen[] = [
  (name, rng) => {
    const a = int(rng, 2, 5);
    const b = int(rng, 2, 9);
    const ans = a * b;
    const q = name + '每次巡逻要走 ' + a + ' 分钟，今天巡逻了 ' + b + ' 次，一共走了多少分钟？';
    return numQuiz(
      makeNum(q, 'math', a + ' × ' + b + ' = ' + ans + '（分钟）。', '表内乘法'),
      ans,
      rng,
      9,
      0
    );
  },
  twoDigitSumGen(
    '王子带着 {a} 个勇气徽章，程程又送给他 {b} 个，一共有多少个{thing}？',
    '勇气徽章',
    15,
    40,
    6,
    25
  ),
];

// —— 反派萌可 ——
const VILLAIN_GEN: Gen = (name, rng) => {
  const ones = int(rng, 1, 8);
  const a = 10 + ones;
  const b = int(rng, ones + 1, 9);
  const ans = a - b;
  const q = name + '把 ' + b + ' 个魔方块藏了起来，原来有 ' + a + ' 个，还剩下几个魔方块？';
  return numQuiz(
    makeNum(q, 'math', a + ' − ' + b + ' = ' + ans + '。', '20以内退位减'),
    ans,
    rng,
    6,
    0
  );
};
const genVillain: Gen[] = [
  patternGen('数牌', '找规律', '调皮鬼把{thing}打乱了，不过还是藏着规律'),
  VILLAIN_GEN,
];

// —— 传奇萌可 ——
const genLegend: Gen[] = [
  (name, rng) => {
    const b = int(rng, 2, 9);
    const ans = 4 * b;
    const q =
      '传说中，每株四叶草有 4 片叶子。' + name + '送给程程 ' + b + ' 株，一共有多少片叶子？';
    return numQuiz(
      makeNum(q, 'math', '4 × ' + b + ' = ' + ans + '（片）。', '表内乘法'),
      ans,
      rng,
      9,
      0
    );
  },
  twoDigitSumGen(
    '{n}的宝袋里有 {a} 颗幸运星，又飞来了 {b} 颗，一共有多少颗{thing}？',
    '幸运星',
    12,
    45,
    8,
    38
  ),
];

// —— 引导萌可 ——
const genGuide: Gen[] = [
  (name, rng) => {
    const total = int(rng, 5, 10);
    const k = int(rng, 2, total - 1);
    const ans = total - k + 1;
    const q = '小萌可们排成一队，' + name + '从前面数是第 ' + k + ' 个。从后面数，它是第几个？';
    return numQuiz(
      makeNum(
        q,
        'logic',
        '一共 ' + total + ' 个：' + total + ' − ' + k + ' + 1 = ' + ans + '。',
        '排队问题'
      ),
      ans,
      rng,
      3,
      1
    );
  },
];

const DEFAULT_GEN: Gen = (name, rng) => {
  const a = int(rng, 5, 9);
  const b = int(rng, 10 - a, 9);
  const ans = a + b;
  const q = name + '拿出 ' + a + ' 颗星星，又找来 ' + b + ' 颗，一共有多少颗星星？';
  return numQuiz(
    makeNum(q, 'math', a + ' + ' + b + ' = ' + ans + '。', '20以内进位加'),
    ans,
    rng,
    6,
    0
  );
};

const BY_CAT: Record<string, Gen[]> = {
  royal: genRoyal,
  mo: genMo,
  key: genKey,
  jewel: genJewel,
  sweetie: genSweetie,
  star: genStar,
  princess: genPrincess,
  prince: genPrince,
  villain: genVillain,
  legend: genLegend,
  guide: genGuide,
};

/** 出题只需要萌可的 key / name / category 三个字段（练习页只把这三个字段传给客户端） */
export type PracticeChar = Pick<MokoChar, 'key' | 'name' | 'category'>;

/** 给图鉴远征章节自动出题：系列主题题库 + 确定性种子（childId 混入实现多娃差异化） */
export function buildAutoQuiz(m: PracticeChar, childId?: number): StoryQuiz {
  const seed =
    childId != null ? (hashStr(m.key) ^ Math.imul(childId, 0x9e3779b1)) >>> 0 : hashStr(m.key);
  const rng = seededRng(seed);
  const gens = BY_CAT[m.category] ?? [DEFAULT_GEN];
  const gen = gens[int(rng, 0, gens.length - 1)];
  return gen(m.name, rng);
}

/**
 * 🎯 「只练这一类」：从图鉴远征的题库里，把 tag 相同的题凑成一组练习（默认 6 题）。
 * 同一只萌可换不同的 childId 盐值就能出多道不同的题；题干去重后按种子洗牌取前 count 道。
 * 没有这一类题（例如主线独有的「故事理解」「字母发音」）返回空数组。
 */
export function buildTagPractice(
  chars: PracticeChar[],
  tag: string,
  seed = 1,
  count = 6
): StoryQuiz[] {
  const want = tag.trim();
  if (!want || chars.length === 0 || count <= 0) return [];
  const seen = new Set<string>();
  const pool: StoryQuiz[] = [];
  for (let salt = 0; salt < 24 && pool.length < 80; salt++) {
    for (const m of chars) {
      const q = buildAutoQuiz(m, seed + salt * 131 + 1);
      if (q.tag !== want || seen.has(q.q)) continue;
      seen.add(q.q);
      pool.push(q);
    }
  }
  if (pool.length === 0) return [];
  const shuffled = seededShuffle(pool, (seed >>> 0) ^ (hashStr(want) >>> 0) || 1);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}
