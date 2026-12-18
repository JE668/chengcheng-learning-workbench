// 病句法庭：GA 风格 courtroom-reaction 小游戏。
// 每一「堂」是一句小学中年级的句子：先敲法槌判定它通顺还是有毛病，
// 判成有毛病再指出病因，才能过堂。判错或超时都少一次法槌。
// 纯函数、无 DOM、无随机源（随机只来自传入的 seed），方便服务端重放校验。
import { makeRng } from '@/lib/ga-engine';

export type ReasonId = 'missing' | 'match' | 'order' | 'repeat' | 'contradict';

export interface CourtReason {
  id: ReasonId;
  /** 病因标签（孩子看得懂的说法） */
  label: string;
  /** 一句话解释 */
  hint: string;
}

export const REASONS: CourtReason[] = [
  { id: 'missing', label: '缺了谁 / 什么', hint: '句子少了主角，不知道是谁在做什么。' },
  { id: 'match', label: '前后搭配不上', hint: '两个词放一起说不通，得换掉一个。' },
  { id: 'order', label: '词序颠倒了', hint: '意思没错，但词的先后放错了位置。' },
  { id: 'repeat', label: '重复啰嗦', hint: '两个词说的是同一件事，留一个就够。' },
  { id: 'contradict', label: '自相矛盾', hint: '前半句和后半句说的不是一回事。' },
];

export function reasonById(id: ReasonId): CourtReason {
  return REASONS.find((r) => r.id === id) ?? REASONS[0];
}

export interface CourtEntry {
  id: string;
  text: string;
  /** true = 病句，false = 通顺句 */
  bad: boolean;
  /** 病句才有：病因 */
  reason?: ReasonId;
  /** 法官笔记：这句为什么有病 / 为什么通顺 */
  tip: string;
  level: 1 | 2 | 3;
}

export const ENTRIES: CourtEntry[] = [
  // —— 通顺句 ——
  {
    id: 'ok-01',
    text: '小猫在窗台上打盹。',
    bad: false,
    tip: '谁、在哪、做什么都说清楚了。',
    level: 1,
  },
  {
    id: 'ok-02',
    text: '妹妹把苹果分给了哥哥。',
    bad: false,
    tip: '「把」字句用得对，谁做了什么一目了然。',
    level: 1,
  },
  {
    id: 'ok-03',
    text: '今天的风很大，树叶沙沙地响。',
    bad: false,
    tip: '两句都有主语，前后也接得上。',
    level: 1,
  },
  {
    id: 'ok-04',
    text: '我一边听音乐，一边做手工。',
    bad: false,
    tip: '「一边……一边……」用得对。',
    level: 2,
  },
  {
    id: 'ok-05',
    text: '爸爸修好了我的自行车。',
    bad: false,
    tip: '谁、做了什么、结果怎样都齐了。',
    level: 2,
  },
  {
    id: 'ok-06',
    text: '雨停了，太阳从云里钻出来。',
    bad: false,
    tip: '前后句意连贯，没有多余的词。',
    level: 2,
  },
  {
    id: 'ok-07',
    text: '虽然天气很冷，但是他还是坚持晨跑。',
    bad: false,
    tip: '「虽然……但是……」前后不打架。',
    level: 3,
  },
  {
    id: 'ok-08',
    text: '他把书包收拾得整整齐齐。',
    bad: false,
    tip: '「收拾得整整齐齐」搭配得当。',
    level: 3,
  },
  {
    id: 'ok-09',
    text: '老师耐心地听完了我的问题。',
    bad: false,
    tip: '修饰语放在动词前面，语序正确。',
    level: 3,
  },
  // —— 病句 ——
  {
    id: 'bad-01',
    text: '他大约有十岁左右。',
    bad: true,
    reason: 'repeat',
    tip: '「大约」和「左右」意思重复，留一个：他大约十岁。',
    level: 1,
  },
  {
    id: 'bad-02',
    text: '走进教室，看见同学都在读书。',
    bad: true,
    reason: 'missing',
    tip: '没说清是谁走进教室：我走进教室，看见同学都在读书。',
    level: 1,
  },
  {
    id: 'bad-03',
    text: '我第一个先交了作业。',
    bad: true,
    reason: 'repeat',
    tip: '「第一个」和「先」意思重复，留一个：我第一个交了作业。',
    level: 1,
  },
  {
    id: 'bad-04',
    text: '我把今天的作业已经写完了。',
    bad: true,
    reason: 'order',
    tip: '「已经」要放到「把」前面：我已经把今天的作业写完了。',
    level: 2,
  },
  {
    id: 'bad-05',
    text: '我每天都听见鸟儿的香味。',
    bad: true,
    reason: 'match',
    tip: '「听见」只能配声音，香味要「闻到」：我每天都闻到鸟儿的香味。',
    level: 2,
  },
  {
    id: 'bad-06',
    text: '在操场上快乐地做游戏。',
    bad: true,
    reason: 'missing',
    tip: '缺了做游戏的人：同学们在操场上快乐地做游戏。',
    level: 2,
  },
  {
    id: 'bad-07',
    text: '老师发给每我们人一本新书。',
    bad: true,
    reason: 'order',
    tip: '「我们每人」才是对的顺序：老师发给我们每人一本新书。',
    level: 2,
  },
  {
    id: 'bad-08',
    text: '他的字写得非常认真。',
    bad: true,
    reason: 'match',
    tip: '「认真」是说态度的，字要写「工整」：他的字写得非常工整。',
    level: 2,
  },
  {
    id: 'bad-09',
    text: '我们一起共同完成了这幅画。',
    bad: true,
    reason: 'repeat',
    tip: '「一起」和「共同」意思重复，留一个就够。',
    level: 2,
  },
  {
    id: 'bad-10',
    text: '我肯定他大概会来。',
    bad: true,
    reason: 'contradict',
    tip: '「肯定」和「大概」打架：我猜他大概会来。',
    level: 3,
  },
  {
    id: 'bad-11',
    text: '这道题我全部做对了一半。',
    bad: true,
    reason: 'contradict',
    tip: '「全部」和「一半」对不上：这道题我做对了一半。',
    level: 3,
  },
  {
    id: 'bad-12',
    text: '妈妈把房间打扫得十分整齐。',
    bad: true,
    reason: 'match',
    tip: '房间是打扫得「干净」，东西才摆得「整齐」。',
    level: 3,
  },
  {
    id: 'bad-13',
    text: '他把作业在书包里放。',
    bad: true,
    reason: 'order',
    tip: '语序不对：他把作业放进书包里。',
    level: 3,
  },
  {
    id: 'bad-14',
    text: '因为下雨了，所以没有去公园。',
    bad: true,
    reason: 'missing',
    tip: '没说清是谁没去：因为下雨了，所以我们没有去公园。',
    level: 3,
  },
  {
    id: 'bad-15',
    text: '大家异口同声地一起说出了答案。',
    bad: true,
    reason: 'repeat',
    tip: '「异口同声」已经含「一起」，再说一次就啰嗦了。',
    level: 3,
  },
];

export interface CourtLevel {
  name: string;
  title: string;
  tag: string;
  goal: number;
  /** 法槌 = 这一局能判错几次 */
  gavels: number;
}

export const COURT_LEVELS: CourtLevel[] = [
  { name: '学徒', title: '街口小法庭', tag: '6 堂 · 4 次法槌', goal: 6, gavels: 4 },
  { name: '伙计', title: '城东法庭', tag: '8 堂 · 4 次法槌', goal: 8, gavels: 4 },
  { name: '店长', title: '总法庭', tag: '10 堂 · 3 次法槌', goal: 10, gavels: 3 },
];

export const COURT_BASE_SCORE = 12;
export const COURT_STREAK_BONUS = 2;
/** 判出病句并说对病因的「一锤定音」奖励 */
export const COURT_REASON_BONUS = 6;
export const COURT_PERFECT_BONUS = 8;
export const COURT_WIN_GAVEL_BONUS = 10;
export const MAX_COURT_ACTIONS = 200;
/** 每一堂的庭审时限（秒）：超时算判错 */
export const COURT_TIME = 20;

export function normalizeCourtLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level) || 1);
  if (n < 1) return 1;
  if (n > 3) return 3;
  return n as 1 | 2 | 3;
}

export function courtConfig(level?: number): CourtLevel {
  return COURT_LEVELS[normalizeCourtLevel(level) - 1];
}

export function courtOrderLine(index: number): string {
  return '第 ' + (index + 1) + ' 堂：读一读卷宗上的句子，敲下你的判断。';
}

export interface CourtRound {
  id: string;
  text: string;
  bad: boolean;
  /** 病句才有：三个病因选项 */
  options: ReasonId[];
  /** 正确病因在 options 里的下标；通顺句为 -1 */
  answerIndex: number;
  orderLine: string;
  tip: string;
}

/** 病句的「病因选项」：正确项 + 两个别的病因，打乱后给出 */
function reasonOptions(
  rng: ReturnType<typeof makeRng>,
  reason: ReasonId
): { options: ReasonId[]; answerIndex: number } {
  const others = rng.shuffle(REASONS.map((r) => r.id).filter((id) => id !== reason)).slice(0, 2);
  const options = rng.shuffle([reason, ...others]);
  return { options, answerIndex: options.indexOf(reason) };
}

export function buildCourtRun(seed: number, level?: number): CourtRound[] {
  const lv = normalizeCourtLevel(level);
  const cfg = COURT_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  const pool = ENTRIES.filter((e) => e.level <= lv);
  const badPool = rng.shuffle(pool.filter((e) => e.bad));
  const okPool = rng.shuffle(pool.filter((e) => !e.bad));
  const rounds: CourtRound[] = [];
  let bi = 0;
  let oi = 0;
  for (let i = 0; i < cfg.goal; i += 1) {
    const canBad = bi < badPool.length;
    const canOk = oi < okPool.length;
    const wantBad = canBad && (!canOk || rng.chance(0.65));
    const entry = wantBad ? badPool[bi++] : okPool[oi++];
    const opts =
      entry.bad && entry.reason
        ? reasonOptions(rng, entry.reason)
        : { options: [] as ReasonId[], answerIndex: -1 };
    rounds.push({
      id: entry.id,
      text: entry.text,
      bad: entry.bad,
      options: opts.options,
      answerIndex: opts.answerIndex,
      orderLine: courtOrderLine(i),
      tip: entry.tip,
    });
  }
  return rounds;
}
