import { makeRng } from '@/lib/ga-engine';

/**
 * 故事岔路（story-fork）规则层
 *
 * 一条主线的短篇推理故事：孩子当小侦探，每一处都有三个说法，只有一个是靠得住的那一步。
 * 选对了故事往前走，选错了折一次「回看」（回看次数用完故事就停在那里）。
 *
 * 全部是纯函数：同一种子出同一份题面与牌面，服务端可原样重放判分。
 */

export interface ForkOption {
  text: string;
  ok: boolean;
  why: string;
}

export interface ForkStep {
  id: number;
  scene: string;
  question: string;
  options: ForkOption[];
}

export interface ForkLevel {
  name: string;
  title: string;
  tag: string;
  looks: number;
  options: number;
}

export interface ForkChoice {
  text: string;
  ok: boolean;
}

export interface ForkRound {
  id: number;
  scene: string;
  question: string;
  choices: ForkChoice[];
  answer: number;
  orderLine: string;
}

export const STORY_BASE_SCORE = 12;
export const STORY_STREAK_BONUS = 2;
export const STORY_PERFECT_BONUS = 8;
export const STORY_WIN_LOOK_BONUS = 10;
export const MAX_STORY_ACTIONS = 200;

export const STORY_LEVELS: ForkLevel[] = [
  {
    name: '学徒',
    title: '巷口小侦探',
    tag: '10 处线索 · 3 次回看 · 2 个说法',
    looks: 3,
    options: 2,
  },
  { name: '伙计', title: '街坊查案', tag: '10 处线索 · 3 次回看 · 3 个说法', looks: 3, options: 3 },
  { name: '掌柜', title: '整条巷子', tag: '10 处线索 · 2 次回看 · 3 个说法', looks: 2, options: 3 },
];

export function normalizeStoryLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number.isFinite(level) ? (level as number) : 1);
  if (n < 1) return 1;
  if (n > 3) return 3;
  return n as 1 | 2 | 3;
}

export function storyConfig(level?: number): ForkLevel {
  return STORY_LEVELS[normalizeStoryLevel(level) - 1];
}

export const STORY_STEPS: ForkStep[] = [
  {
    id: 1,
    scene: '清晨，巷口杂货店的木门上挂着的铜铃不见了，地上只留下一小截断绳。',
    question: '先看哪里，最有可能找到线索？',
    options: [
      {
        text: '看看断绳的断口是磨断的还是剪断的。',
        ok: true,
        why: '断口能说出是绳子自己断的，还是有人动了手。',
      },
      {
        text: '先去问店里的小猫有没有看见。',
        ok: false,
        why: '小猫既记不住也说不清，这一步问不出东西。',
      },
      { text: '直接去街上喊谁偷了铃铛。', ok: false, why: '还没有证据就喊人，容易冤枉好人。' },
    ],
  },
  {
    id: 2,
    scene: '断口齐得像一刀切过，绳头一点毛边都没有。',
    question: '断口这么齐，说明什么？',
    options: [
      {
        text: '有人拿剪刀一类的工具剪断的。',
        ok: true,
        why: '剪断的绳头才这么齐，自己磨断会起毛。',
      },
      {
        text: '铃铛太重，把绳子坠断了。',
        ok: false,
        why: '坠断的绳头会拉长起毛，不会齐得像切口。',
      },
      { text: '被老鼠咬断的。', ok: false, why: '咬断的断口参差不齐，还常带牙印。' },
    ],
  },
  {
    id: 3,
    scene: '店门口的石阶上有一串湿脚印，从台阶一直走进巷子深处。',
    question: '脚印还是湿的，说明什么？',
    options: [
      {
        text: '留下脚印的人刚走过不久。',
        ok: true,
        why: '水还没干，说明时间很近，顺着脚印追还来得及。',
      },
      { text: '脚印是昨天留下的。', ok: false, why: '昨天留下的脚印早就干了，不会还湿着。' },
      {
        text: '有人故意洒了水，想骗我们。',
        ok: false,
        why: '洒水是凭空猜想，脚印形状明明是踩出来的。',
      },
    ],
  },
  {
    id: 4,
    scene: '巷子深处有一家修伞铺，门口挂满了铜件，老板正低头磨伞骨。',
    question: '怎么开口问，才不冤枉人？',
    options: [
      {
        text: '先说明来意，问今早有没有人来卖过铜件。',
        ok: true,
        why: '说清来意再问，别人才愿意把知道的告诉你。',
      },
      {
        text: '趁老板不注意，先搜一搜他的柜子。',
        ok: false,
        why: '没有凭据就翻别人的东西，会把本来肯帮忙的人得罪。',
      },
      { text: '大声质问他是不是拿走了铃铛。', ok: false, why: '一上来就定人罪名，问不出真话。' },
    ],
  },
  {
    id: 5,
    scene:
      '老板放下锉刀：「今早有个孩子拿来一只旧铃铛，说要换两根冰棍钱，我看铃铛上刻着字就没收。」',
    question: '这句话里，哪一点最要紧？',
    options: [
      {
        text: '铃铛上刻着字，能认出是谁家的。',
        ok: true,
        why: '刻字是能对上主人的凭据，比冰棍钱要紧得多。',
      },
      { text: '孩子想换两根冰棍。', ok: false, why: '换多少钱说明不了铃铛是谁的。' },
      {
        text: '老板没有收下铃铛。',
        ok: false,
        why: '老板收没收，都改变不了铃铛已经被拿走这件事。',
      },
    ],
  },
  {
    id: 6,
    scene: '老板把铃铛拿出来，铃身上刻着一个「陈」字，边角还有一道旧磕痕。',
    question: '接下来该找谁？',
    options: [
      {
        text: '找姓陈的街坊核对铃铛上的字，确认主人。',
        ok: true,
        why: '刻字是凭据，找到姓陈的人才能确认铃铛是谁的。',
      },
      {
        text: '先把铃铛挂在修伞铺门口等失主来认。',
        ok: false,
        why: '等是等不出结果的，线索已经指到姓陈的人身上了。',
      },
      {
        text: '把铃铛交给路上遇到的第一位大人。',
        ok: false,
        why: '随手交给陌生人，铃铛可能再也找不回来。',
      },
    ],
  },
  {
    id: 7,
    scene:
      '姓陈的老先生住在巷尾，他摸着铃铛上的旧磕痕说：「这是我门口的，昨夜有人在我门口停留了好一会儿。」',
    question: '这句证词里，哪一点最有用？',
    options: [
      {
        text: '昨夜有人在门口停留过，时间正好对得上。',
        ok: true,
        why: '时间和铃铛不见的夜里对得上，这才是线索。',
      },
      { text: '老先生住在巷尾。', ok: false, why: '住哪儿只说明位置，跟谁拿走了铃铛没关系。' },
      { text: '铃铛是铜做的。', ok: false, why: '材质是早就知道的事，推不出新东西。' },
    ],
  },
  {
    id: 8,
    scene: '老先生又说：「昨夜雨大，那个孩子在我门口躲雨，走的时候手里多了一样亮亮的东西。」',
    question: '这条线索说明什么？',
    options: [
      {
        text: '躲雨的孩子很可能顺手拿走了铃铛。',
        ok: true,
        why: '时间、地点、手里的东西都对上了，这条线索最说得通。',
      },
      { text: '雨夜里根本没人出门。', ok: false, why: '老先生明明看见有人躲雨，这条跟证词相反。' },
      {
        text: '亮亮的东西一定是一把雨伞。',
        ok: false,
        why: '猜成雨伞太随意，铃铛是铜的，夜里也会发亮。',
      },
    ],
  },
  {
    id: 9,
    scene: '老先生记得，那孩子穿一件蓝布褂子，两只袖子都湿到肘部。',
    question: '怎么用这条线索最稳妥？',
    options: [
      {
        text: '在巷子里找穿蓝布褂子、袖子湿到肘部的孩子，问清情况。',
        ok: true,
        why: '照着看得见的特征去找人，才能问到当事人。',
      },
      {
        text: '在巷口贴一张「抓小偷」的告示。',
        ok: false,
        why: '还没问过就先定罪名，会把孩子吓跑。',
      },
      {
        text: '把线索讲给每一个人，让大家一起猜。',
        ok: false,
        why: '人多嘴杂，猜出来的东西不能当证据。',
      },
    ],
  },
  {
    id: 10,
    scene:
      '孩子找到了，他低头承认：「躲雨时看见门上的铃铛好看，顺手摘下想换冰棍，一直不敢还回来。」',
    question: '最后怎么处理最妥当？',
    options: [
      {
        text: '让他把铃铛还给主人、当面道歉，再把事情讲清楚。',
        ok: true,
        why: '认错、归还、说明白，才是把事情真正了结。',
      },
      { text: '当众大声责备他，让大家都知道。', ok: false, why: '当众羞辱只会让他更不敢认错。' },
      {
        text: '算了，铃铛不值钱，不用还了。',
        ok: false,
        why: '不归还就没有承担后果，错的事没被纠正。',
      },
    ],
  },
];

export function storyOrderLine(id: number, question: string): string {
  return '第 ' + id + ' 处：' + question;
}

export function buildStoryRun(seed: number, level?: number): ForkRound[] {
  const cfg = storyConfig(level);
  const rng = makeRng(seed >>> 0 || 1);
  return STORY_STEPS.map((step) => {
    const right = step.options.find((o) => o.ok);
    const wrong = step.options.filter((o) => !o.ok);
    const picked = wrong.slice(0, Math.max(0, cfg.options - 1));
    const pool = [right, ...picked].filter((o): o is ForkOption => Boolean(o));
    const shuffled = rng.shuffle(pool);
    const choices = shuffled.map((o) => ({ text: o.text, ok: o.ok }));
    return {
      id: step.id,
      scene: step.scene,
      question: step.question,
      choices,
      answer: choices.findIndex((c) => c.ok),
      orderLine: storyOrderLine(step.id, step.question),
    };
  });
}
