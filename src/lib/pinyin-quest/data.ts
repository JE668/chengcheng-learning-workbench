/**
 * 📚 拼音闯关（比赛集训）内容源 —— 五份《一年级汉语拼音闯关练习卷》原样结构化。
 *
 * 为什么单独建数据文件：五卷是家长手里的固定材料，比赛前不会变；页面、规则、测试
 * 都从这里取内容，改一处即可。内容与 docx 逐项对齐（40 分听辨 + 40 分拼词 + 20 分读句）。
 *
 * 注意：docx 里混用了 U+0261（ɡ，手写体 g），这里统一成 ASCII 的 g，否则 TTS 与检索都会失配。
 */

export type PairKind = 'initial' | 'final';

/** 一张「双胞胎卡」上要被听出来的那个音：shows 是卡面，py/han 用来借汉字发声。 */
export interface Probe {
  shows: string;
  py: string;
  /** TTS 借这个汉字发音（声调与音节都靠它，必须同音同调） */
  han: string;
}

/** 一组最小对立对（b—d / ai—ei …），两侧各挂 3 个例题。 */
export interface PairRound {
  key: string;
  kind: PairKind;
  a: string;
  b: string;
  aProbes: Probe[];
  bProbes: Probe[];
}

export interface WordSyllable {
  py: string;
  han: string;
  /** 朗读时借用的汉字：han 是多音字时（如「音乐」的「乐」其实是 lè）用它纠正发音。 */
  speak?: string;
}

export interface Word {
  han: string;
  emoji?: string;
  syllables: WordSyllable[];
}

export type SceneKey = 'bloom' | 'playground' | 'sky' | 'rabbit' | 'music';

export interface SentenceChar {
  hz: string;
  py: string;
}

export interface Sentence {
  scene: SceneKey;
  chars: SentenceChar[];
}

export interface Paper {
  id: string;
  no: number;
  title: string;
  initials: PairRound[];
  finals: PairRound[];
  whole: string[];
  words: Word[];
  sentence: Sentence;
}

const p = (shows: string, py: string, han: string): Probe => ({ shows, py, han });

export const PAPERS: Paper[] = [
  {
    id: 'p1',
    no: 1,
    title: '练习卷一',
    initials: [
      {
        key: 'b-d',
        kind: 'initial',
        a: 'b',
        b: 'd',
        aProbes: [p('b', 'bà', '爸'), p('b', 'bāo', '包'), p('b', 'bī', '逼')],
        bProbes: [p('d', 'dà', '大'), p('d', 'dāo', '刀'), p('d', 'dī', '低')],
      },
      {
        key: 'p-q',
        kind: 'initial',
        a: 'p',
        b: 'q',
        aProbes: [p('p', 'pá', '爬'), p('p', 'pī', '批'), p('p', 'pí', '皮')],
        bProbes: [p('q', 'qí', '骑'), p('q', 'qī', '七'), p('q', 'qì', '气')],
      },
    ],
    finals: [
      {
        key: 'a-o',
        kind: 'final',
        a: 'a',
        b: 'o',
        aProbes: [p('a', 'bā', '八'), p('a', 'ā', '阿'), p('a', 'mā', '妈')],
        bProbes: [p('o', 'bō', '波'), p('o', 'ō', '喔'), p('o', 'mō', '摸')],
      },
      {
        key: 'i-u',
        kind: 'final',
        a: 'i',
        b: 'u',
        aProbes: [p('i', 'bǐ', '笔'), p('i', 'dī', '低'), p('i', 'tī', '踢')],
        bProbes: [p('u', 'bù', '不'), p('u', 'dū', '督'), p('u', 'tù', '兔')],
      },
      {
        key: 'ai-ei',
        kind: 'final',
        a: 'ai',
        b: 'ei',
        aProbes: [p('ai', 'bái', '白'), p('ai', 'kāi', '开'), p('ai', 'cài', '菜')],
        bProbes: [p('ei', 'bēi', '杯'), p('ei', 'hēi', '黑'), p('ei', 'mèi', '妹')],
      },
    ],
    whole: ['zhi', 'chi', 'si', 'yi'],
    words: [
      {
        han: '白云',
        emoji: '☁️',
        syllables: [
          { py: 'bái', han: '白' },
          { py: 'yún', han: '云' },
        ],
      },
      {
        han: '学习',
        emoji: '📖',
        syllables: [
          { py: 'xué', han: '学' },
          { py: 'xí', han: '习' },
        ],
      },
      {
        han: '竹子',
        emoji: '🎋',
        syllables: [
          { py: 'zhú', han: '竹' },
          { py: 'zi', han: '子' },
        ],
      },
      {
        han: '蜻蜓',
        syllables: [
          { py: 'qīng', han: '蜻' },
          { py: 'tíng', han: '蜓' },
        ],
      },
    ],
    sentence: {
      scene: 'bloom',
      chars: [
        { hz: '春', py: 'chūn' },
        { hz: '天', py: 'tiān' },
        { hz: '的', py: 'de' },
        { hz: '花', py: 'huā' },
        { hz: '园', py: 'yuán' },
        { hz: '里', py: 'lǐ' },
        { hz: '开', py: 'kāi' },
        { hz: '满', py: 'mǎn' },
        { hz: '了', py: 'le' },
        { hz: '鲜', py: 'xiān' },
        { hz: '花', py: 'huā' },
      ],
    },
  },
  {
    id: 'p2',
    no: 2,
    title: '练习卷二',
    initials: [
      {
        key: 'm-n',
        kind: 'initial',
        a: 'm',
        b: 'n',
        aProbes: [p('m', 'mǎ', '马'), p('m', 'māo', '猫'), p('m', 'mén', '门')],
        bProbes: [p('n', 'nǎ', '哪'), p('n', 'ná', '拿'), p('n', 'niú', '牛')],
      },
      {
        key: 'f-h',
        kind: 'initial',
        a: 'f',
        b: 'h',
        aProbes: [p('f', 'fā', '发'), p('f', 'fēi', '飞'), p('f', 'fàn', '饭')],
        bProbes: [p('h', 'hā', '哈'), p('h', 'hēi', '黑'), p('h', 'hàn', '汗')],
      },
    ],
    finals: [
      {
        key: 'ao-ou',
        kind: 'final',
        a: 'ao',
        b: 'ou',
        aProbes: [p('ao', 'dào', '到'), p('ao', 'gāo', '高'), p('ao', 'māo', '猫')],
        bProbes: [p('ou', 'dòu', '豆'), p('ou', 'gǒu', '狗'), p('ou', 'móu', '谋')],
      },
      {
        key: 'an-ang',
        kind: 'final',
        a: 'an',
        b: 'ang',
        aProbes: [p('an', 'bān', '班'), p('an', 'sān', '三'), p('an', 'fàn', '饭')],
        bProbes: [p('ang', 'bāng', '帮'), p('ang', 'sāng', '桑'), p('ang', 'fàng', '放')],
      },
      {
        key: 'en-eng',
        kind: 'final',
        a: 'en',
        b: 'eng',
        aProbes: [p('en', 'fēn', '分'), p('en', 'mén', '门'), p('en', 'běn', '本')],
        bProbes: [p('eng', 'fēng', '风'), p('eng', 'méng', '蒙'), p('eng', 'bēng', '崩')],
      },
    ],
    whole: ['ri', 'zi', 'wu', 'yu'],
    words: [
      {
        han: '瓜果',
        emoji: '🍈',
        syllables: [
          { py: 'guā', han: '瓜' },
          { py: 'guǒ', han: '果' },
        ],
      },
      {
        han: '青蛙',
        emoji: '🐸',
        syllables: [
          { py: 'qīng', han: '青' },
          { py: 'wā', han: '蛙' },
        ],
      },
      {
        han: '游泳',
        emoji: '🏊',
        syllables: [
          { py: 'yóu', han: '游' },
          { py: 'yǒng', han: '泳' },
        ],
      },
      {
        han: '绿叶',
        emoji: '🍃',
        syllables: [
          { py: 'lǜ', han: '绿' },
          { py: 'yè', han: '叶' },
        ],
      },
    ],
    sentence: {
      scene: 'playground',
      chars: [
        { hz: '小', py: 'xiǎo' },
        { hz: '朋', py: 'péng' },
        { hz: '友', py: 'yǒu' },
        { hz: '们', py: 'men' },
        { hz: '在', py: 'zài' },
        { hz: '操', py: 'cāo' },
        { hz: '场', py: 'chǎng' },
        { hz: '上', py: 'shàng' },
        { hz: '做', py: 'zuò' },
        { hz: '游', py: 'yóu' },
        { hz: '戏', py: 'xì' },
      ],
    },
  },
  {
    id: 'p3',
    no: 3,
    title: '练习卷三',
    initials: [
      {
        key: 'z-zh',
        kind: 'initial',
        a: 'z',
        b: 'zh',
        aProbes: [p('z', 'zǎo', '早'), p('z', 'zī', '姿'), p('z', 'zì', '字')],
        bProbes: [p('zh', 'zhǎo', '找'), p('zh', 'zhī', '知'), p('zh', 'zhì', '志')],
      },
      {
        key: 'c-ch',
        kind: 'initial',
        a: 'c',
        b: 'ch',
        aProbes: [p('c', 'cǎo', '草'), p('c', 'cāi', '猜'), p('c', 'cì', '刺')],
        bProbes: [p('ch', 'chǎo', '吵'), p('ch', 'chāi', '拆'), p('ch', 'chì', '翅')],
      },
    ],
    finals: [
      {
        key: 'u-ü',
        kind: 'final',
        a: 'u',
        b: 'ü',
        aProbes: [p('u', 'lù', '路'), p('u', 'bù', '不'), p('u', 'tù', '兔')],
        bProbes: [p('ü', 'lǜ', '绿'), p('ü', 'nǚ', '女'), p('ü', 'jú', '菊')],
      },
      {
        key: 'ui-iu',
        kind: 'final',
        a: 'ui',
        b: 'iu',
        aProbes: [p('ui', 'duì', '对'), p('ui', 'shuǐ', '水'), p('ui', 'guì', '贵')],
        bProbes: [p('iu', 'diū', '丢'), p('iu', 'liù', '六'), p('iu', 'qiū', '秋')],
      },
      {
        key: 'in-ing',
        kind: 'final',
        a: 'in',
        b: 'ing',
        aProbes: [p('in', 'jīn', '金'), p('in', 'xīn', '心'), p('in', 'lín', '林')],
        bProbes: [p('ing', 'jīng', '京'), p('ing', 'xīng', '星'), p('ing', 'líng', '铃')],
      },
    ],
    whole: ['ye', 'yue', 'yuan', 'yin'],
    words: [
      {
        han: '耳朵',
        emoji: '👂',
        syllables: [
          { py: 'ěr', han: '耳' },
          { py: 'duǒ', han: '朵' },
        ],
      },
      {
        han: '水果',
        emoji: '🍎',
        syllables: [
          { py: 'shuǐ', han: '水' },
          { py: 'guǒ', han: '果' },
        ],
      },
      {
        han: '金鱼',
        emoji: '🐠',
        syllables: [
          { py: 'jīn', han: '金' },
          { py: 'yú', han: '鱼' },
        ],
      },
      {
        han: '刺猬',
        emoji: '🦔',
        syllables: [
          { py: 'cì', han: '刺' },
          { py: 'wèi', han: '猬' },
        ],
      },
    ],
    sentence: {
      scene: 'sky',
      chars: [
        { hz: '蓝', py: 'lán' },
        { hz: '蓝', py: 'lán' },
        { hz: '的', py: 'de' },
        { hz: '天', py: 'tiān' },
        { hz: '空', py: 'kōng' },
        { hz: '中', py: 'zhōng' },
        { hz: '飘', py: 'piāo' },
        { hz: '着', py: 'zhe' },
        { hz: '白', py: 'bái' },
        { hz: '云', py: 'yún' },
      ],
    },
  },
  {
    id: 'p4',
    no: 4,
    title: '练习卷四',
    initials: [
      {
        key: 's-sh',
        kind: 'initial',
        a: 's',
        b: 'sh',
        aProbes: [p('s', 'sān', '三'), p('s', 'sì', '四'), p('s', 'sǎ', '洒')],
        bProbes: [p('sh', 'shān', '山'), p('sh', 'shì', '是'), p('sh', 'shǎ', '傻')],
      },
      {
        key: 'j-q',
        kind: 'initial',
        a: 'j',
        b: 'q',
        aProbes: [p('j', 'jī', '鸡'), p('j', 'jǐ', '几'), p('j', 'jiā', '家')],
        bProbes: [p('q', 'qī', '七'), p('q', 'qǐ', '起'), p('q', 'qiā', '掐')],
      },
    ],
    finals: [
      {
        key: 'ie-üe',
        kind: 'final',
        a: 'ie',
        b: 'üe',
        aProbes: [p('ie', 'xiē', '些'), p('ie', 'jié', '节'), p('ie', 'miè', '灭')],
        bProbes: [p('üe', 'xuē', '靴'), p('üe', 'jué', '决'), p('üe', 'yuè', '月')],
      },
      {
        key: 'un-ün',
        kind: 'final',
        a: 'un',
        b: 'ün',
        aProbes: [p('un', 'chún', '纯'), p('un', 'lún', '轮'), p('un', 'dūn', '蹲')],
        bProbes: [p('ün', 'qún', '群'), p('ün', 'jūn', '军'), p('ün', 'xūn', '熏')],
      },
      {
        key: 'ian-iang',
        kind: 'final',
        a: 'ian',
        b: 'iang',
        aProbes: [p('ian', 'xiān', '先'), p('ian', 'tiān', '天'), p('ian', 'lián', '连')],
        bProbes: [p('iang', 'xiāng', '香'), p('iang', 'jiāng', '江'), p('iang', 'liáng', '凉')],
      },
    ],
    whole: ['yun', 'ying', 'shi', 'ci'],
    words: [
      {
        han: '圆圈',
        emoji: '⭕',
        syllables: [
          { py: 'yuán', han: '圆' },
          { py: 'quān', han: '圈' },
        ],
      },
      {
        han: '狮子',
        emoji: '🦁',
        syllables: [
          { py: 'shī', han: '狮' },
          { py: 'zi', han: '子' },
        ],
      },
      {
        han: '香蕉',
        emoji: '🍌',
        syllables: [
          { py: 'xiāng', han: '香' },
          { py: 'jiāo', han: '蕉' },
        ],
      },
      {
        han: '月饼',
        emoji: '🥮',
        syllables: [
          { py: 'yuè', han: '月' },
          { py: 'bǐng', han: '饼' },
        ],
      },
    ],
    sentence: {
      scene: 'rabbit',
      chars: [
        { hz: '小', py: 'xiǎo' },
        { hz: '兔', py: 'tù' },
        { hz: '子', py: 'zi' },
        { hz: '在', py: 'zài' },
        { hz: '草', py: 'cǎo' },
        { hz: '地', py: 'dì' },
        { hz: '上', py: 'shàng' },
        { hz: '吃', py: 'chī' },
        { hz: '青', py: 'qīng' },
        { hz: '草', py: 'cǎo' },
      ],
    },
  },
  {
    id: 'p5',
    no: 5,
    title: '练习卷五',
    initials: [
      {
        key: 'n-l',
        kind: 'initial',
        a: 'n',
        b: 'l',
        aProbes: [p('n', 'nǎo', '脑'), p('n', 'nǎi', '奶'), p('n', 'niú', '牛')],
        bProbes: [p('l', 'lǎo', '老'), p('l', 'lái', '来'), p('l', 'liú', '刘')],
      },
      {
        key: 'g-k',
        kind: 'initial',
        a: 'g',
        b: 'k',
        aProbes: [p('g', 'gǒu', '狗'), p('g', 'gāo', '高'), p('g', 'gē', '哥')],
        bProbes: [p('k', 'kǒu', '口'), p('k', 'kāi', '开'), p('k', 'kē', '科')],
      },
    ],
    finals: [
      {
        key: 'e-er',
        kind: 'final',
        a: 'e',
        b: 'er',
        aProbes: [p('e', 'é', '鹅'), p('e', 'hē', '喝'), p('e', 'gē', '哥')],
        bProbes: [p('er', 'ér', '儿'), p('er', 'ěr', '耳'), p('er', 'èr', '二')],
      },
      {
        key: 'ü-üe',
        kind: 'final',
        a: 'ü',
        b: 'üe',
        aProbes: [p('ü', 'yú', '鱼'), p('ü', 'jú', '菊'), p('ü', 'nǚ', '女')],
        bProbes: [p('üe', 'yuè', '月'), p('üe', 'xuě', '雪'), p('üe', 'jué', '决')],
      },
      {
        key: 'ong-eng',
        kind: 'final',
        a: 'ong',
        b: 'eng',
        aProbes: [p('ong', 'dōng', '冬'), p('ong', 'hóng', '红'), p('ong', 'sōng', '松')],
        bProbes: [p('eng', 'dēng', '灯'), p('eng', 'héng', '横'), p('eng', 'sēng', '僧')],
      },
    ],
    whole: ['zhi', 'zi', 'chi', 'ci'],
    words: [
      {
        han: '音乐',
        emoji: '🎵',
        syllables: [
          { py: 'yīn', han: '音' },
          { py: 'yuè', han: '乐', speak: '月' },
        ],
      },
      {
        han: '裙子',
        emoji: '👗',
        syllables: [
          { py: 'qún', han: '裙' },
          { py: 'zi', han: '子' },
        ],
      },
      {
        han: '老师',
        emoji: '👩‍🏫',
        syllables: [
          { py: 'lǎo', han: '老' },
          { py: 'shī', han: '师' },
        ],
      },
      {
        han: '花朵',
        emoji: '🌸',
        syllables: [
          { py: 'huā', han: '花' },
          { py: 'duǒ', han: '朵' },
        ],
      },
    ],
    sentence: {
      scene: 'music',
      chars: [
        { hz: '音', py: 'yīn' },
        { hz: '乐', py: 'yuè' },
        { hz: '教', py: 'jiào' },
        { hz: '室', py: 'shì' },
        { hz: '里', py: 'lǐ' },
        { hz: '传', py: 'chuán' },
        { hz: '出', py: 'chū' },
        { hz: '好', py: 'hǎo' },
        { hz: '听', py: 'tīng' },
        { hz: '的', py: 'de' },
        { hz: '歌', py: 'gē' },
        { hz: '声', py: 'shēng' },
      ],
    },
  },
];

/** 按 id 取卷（找不到返回第一张，页面不会白屏）。 */
export function getPaper(id: string | null | undefined): Paper {
  return PAPERS.find((p) => p.id === id) ?? PAPERS[0];
}

/** 五份卷子的全部整体认读音节（去重、保持出现顺序）。 */
export function allWholeSyllables(): string[] {
  const out: string[] = [];
  for (const paper of PAPERS) for (const s of paper.whole) if (!out.includes(s)) out.push(s);
  return out;
}

/** 全部最小对立对（15 组：10 声母 + 15 韵母中的可听辨部分）。 */
export function allPairs(): PairRound[] {
  return PAPERS.flatMap((p) => [...p.initials, ...p.finals]);
}

/** 全部词语的音节展开（含汉字），BOSS 擂台与拼装台共用。 */
export interface SyllableRef {
  py: string;
  han: string;
  word: string;
}

export function allSyllables(): SyllableRef[] {
  const out: SyllableRef[] = [];
  for (const paper of PAPERS) {
    for (const w of paper.words) {
      for (const s of w.syllables) out.push({ py: s.py, han: s.han, word: w.han });
    }
  }
  return out;
}
