import { makeRng } from '@/lib/ga-engine';

/**
 * 成语对牌（idiom-duel）纯规则层。
 *
 * 每局是一张成语牌：成语缺一个字，对手（书生）先打出一手干扰牌，
 * 孩子从牌桌上挑出能补全成语的那张压上去。压错就少一次「笔墨」，笔墨用完这一局就断。
 *
 * 全部是纯函数：只依赖 seed 与档位，不读时间、不碰 DOM。
 */

type Rng = ReturnType<typeof makeRng>;

export interface IdiomWord {
  id: string;
  /** 四字成语。 */
  idiom: string;
  /** 缺的是第几个字（0–3）。 */
  blank: number;
  /** 这个成语的意思，给孩子当提示。 */
  meaning: string;
}

export const IDIOM_WORDS: IdiomWord[] = [
  { id: 'yixinyiyi', idiom: '一心一意', blank: 1, meaning: '心思专一，不分心' },
  { id: 'huashetianzu', idiom: '画蛇添足', blank: 2, meaning: '做了多余的事，反而不好' },
  { id: 'shouzhudaitu', idiom: '守株待兔', blank: 2, meaning: '死守老办法等运气' },
  { id: 'wangyangbulao', idiom: '亡羊补牢', blank: 2, meaning: '出了错赶紧补救' },
  { id: 'jingdizhiwa', idiom: '井底之蛙', blank: 3, meaning: '见识很少的人' },
  { id: 'duiniutanqin', idiom: '对牛弹琴', blank: 3, meaning: '对不懂的人讲大道理' },
  { id: 'kezhouqiujian', idiom: '刻舟求剑', blank: 3, meaning: '事情变了还用老办法' },
  { id: 'yanerdaoling', idiom: '掩耳盗铃', blank: 2, meaning: '骗自己以为别人不知道' },
  { id: 'bamiaozhuzhang', idiom: '拔苗助长', blank: 2, meaning: '太着急反而坏事' },
  { id: 'hujiashuwei', idiom: '狐假虎威', blank: 2, meaning: '借别人的势力吓唬人' },
  { id: 'jinggongzhiniao', idiom: '惊弓之鸟', blank: 3, meaning: '受过惊，一点动静就害怕' },
  { id: 'hualongdianjing', idiom: '画龙点睛', blank: 2, meaning: '关键一笔让整件事活起来' },
  { id: 'xiongyouchengzhu', idiom: '胸有成竹', blank: 2, meaning: '心里早有把握' },
  { id: 'wangmeizhike', idiom: '望梅止渴', blank: 2, meaning: '用空想安慰自己' },
  { id: 'xuezhongsongtan', idiom: '雪中送炭', blank: 2, meaning: '别人最难时帮他一把' },
  { id: 'jinshangtianhua', idiom: '锦上添花', blank: 2, meaning: '好上再加好' },
  { id: 'zhangdengjiecao', idiom: '张灯结彩', blank: 2, meaning: '挂起灯和彩，很热闹' },
  { id: 'wuguangshise', idiom: '五光十色', blank: 3, meaning: '颜色多，很漂亮' },
  { id: 'qishangbaxia', idiom: '七上八下', blank: 3, meaning: '心里不安稳' },
  { id: 'sanxineryi', idiom: '三心二意', blank: 1, meaning: '拿不定主意' },
  { id: 'wuhusihai', idiom: '五湖四海', blank: 3, meaning: '各地各处' },
  { id: 'wanzhiqianhong', idiom: '万紫千红', blank: 2, meaning: '花草开得很热闹' },
  { id: 'qianjunwanma', idiom: '千军万马', blank: 2, meaning: '人马非常多' },
  { id: 'baifabaizhong', idiom: '百发百中', blank: 3, meaning: '每次都中' },
  { id: 'shiquanshimei', idiom: '十全十美', blank: 3, meaning: '一点缺点都没有' },
  { id: 'datongxiaoyi', idiom: '大同小异', blank: 3, meaning: '大体一样，只差一点' },
  { id: 'zhengxiankonghou', idiom: '争先恐后', blank: 2, meaning: '抢着往前，怕落后' },
  { id: 'xinggaocailie', idiom: '兴高采烈', blank: 3, meaning: '高兴得不得了' },
  { id: 'meifeisewu', idiom: '眉飞色舞', blank: 2, meaning: '高兴得眉开眼笑' },
  { id: 'shoumangjiaoluan', idiom: '手忙脚乱', blank: 3, meaning: '慌乱，不知道先做什么' },
];

export function idiomById(id: string): IdiomWord | undefined {
  return IDIOM_WORDS.find((w) => w.id === id);
}

export interface IdiomLevel {
  name: string;
  title: string;
  tag: string;
  /** 一共打几局。 */
  goal: number;
  /** 笔墨：压错一次少一支，用完这一局就断。 */
  quills: number;
  /** 牌桌上摆几张牌。 */
  options: number;
}

export const IDIOM_LEVELS: IdiomLevel[] = [
  {
    name: '学徒',
    title: '学徒对局',
    tag: '8 局 · 4 支笔墨 · 4 张牌',
    goal: 8,
    quills: 4,
    options: 4,
  },
  {
    name: '伙计',
    title: '伙计对局',
    tag: '10 局 · 4 支笔墨 · 5 张牌',
    goal: 10,
    quills: 4,
    options: 5,
  },
  {
    name: '店长',
    title: '掌柜对局',
    tag: '12 局 · 3 支笔墨 · 6 张牌',
    goal: 12,
    quills: 3,
    options: 6,
  },
];

export const IDIOM_BASE_SCORE = 12;
export const IDIOM_STREAK_BONUS = 2;
export const IDIOM_PERFECT_BONUS = 8;
export const IDIOM_WIN_QUILL_BONUS = 10;
export const MAX_IDIOM_ACTIONS = 200;

export function normalizeIdiomLevel(level?: number): 1 | 2 | 3 {
  const lv = Math.floor(Number(level) || 1);
  return (lv < 1 ? 1 : lv > 3 ? 3 : lv) as 1 | 2 | 3;
}

export function idiomConfig(level?: number): IdiomLevel {
  return IDIOM_LEVELS[normalizeIdiomLevel(level) - 1];
}

/** 带空位的题面，例如 '守 株 ○ 兔'。 */
export function idiomPrompt(word: IdiomWord): string {
  return word.idiom
    .split('')
    .map((c, i) => (i === word.blank ? '○' : c))
    .join(' ');
}

export function idiomOrderLine(id: number, prompt: string): string {
  return '第 ' + id + ' 局：对手先打出一手牌，挑出能补全「' + prompt + '」的那张压上去。';
}

export interface IdiomRound {
  id: number;
  word: IdiomWord;
  /** 题面（缺字用 ○）。 */
  prompt: string;
  /** 牌桌上的字牌。 */
  cards: string[];
  /** 正确牌的下标。 */
  answer: number;
  orderLine: string;
}

/** 萌可（牌桌对面的那位）的抢分节奏：每局它答不答得上来由种子决定，服务端可原样复算。 */
export const RIVAL_STEAL_EVERY = 3;
export const RIVAL_BASE_SCORE = 10;
const RIVAL_CHANCE = [0.45, 0.6, 0.72];

/** 逐局给出「萌可这一局压没压对」。它答对够 RIVAL_STEAL_EVERY 次，就顺走孩子一支笔墨。 */
export function rivalPlan(seed: number, level?: number): boolean[] {
  const lv = normalizeIdiomLevel(level);
  const rng = makeRng((seed >>> 0 || 1) ^ 0x51ed270b);
  const plan: boolean[] = [];
  for (let i = 0; i < idiomConfig(lv).goal; i += 1) plan.push(rng.chance(RIVAL_CHANCE[lv - 1]));
  return plan;
}

/** 前 upto 局里萌可压对了几次。 */
export function rivalOk(plan: readonly boolean[], upto: number): number {
  let n = 0;
  for (let i = 0; i < Math.min(upto, plan.length); i += 1) if (plan[i]) n += 1;
  return n;
}

/** 前 upto 局里萌可拿到的分。 */
export function rivalScoreOf(plan: readonly boolean[], upto: number): number {
  return rivalOk(plan, upto) * RIVAL_BASE_SCORE;
}

/** 前 upto 局里萌可从孩子手里顺走的笔墨数。 */
export function rivalSteals(plan: readonly boolean[], upto: number): number {
  return Math.floor(rivalOk(plan, upto) / RIVAL_STEAL_EVERY);
}

/** 从同一位置的其他成语里挑干扰字，保证不会混进正确字。 */
function pickDistractors(rng: Rng, word: IdiomWord, count: number): string[] {
  const right = word.idiom[word.blank];
  const pool = Array.from(new Set(IDIOM_WORDS.map((w) => w.idiom[w.blank]))).filter(
    (c) => c !== right
  );
  return rng.shuffle(pool).slice(0, count);
}

export function buildIdiomRun(seed: number, level?: number): IdiomRound[] {
  const cfg = idiomConfig(level);
  const rng = makeRng(seed >>> 0 || 1);
  const pool = rng.shuffle(IDIOM_WORDS.slice());
  const rounds: IdiomRound[] = [];
  for (let i = 0; i < cfg.goal; i += 1) {
    const word = pool[i % pool.length];
    const right = word.idiom[word.blank];
    const cards = rng.shuffle([right, ...pickDistractors(rng, word, cfg.options - 1)]);
    const prompt = idiomPrompt(word);
    rounds.push({
      id: i + 1,
      word,
      prompt,
      cards,
      answer: cards.indexOf(right),
      orderLine: idiomOrderLine(i + 1, prompt),
    });
  }
  return rounds;
}

/** 复盘用的题型标签：缺的是第几个字（首字最难）。 */
export function idiomTag(round: IdiomRound): string {
  return '补第 ' + (round.word.blank + 1) + ' 个字';
}
