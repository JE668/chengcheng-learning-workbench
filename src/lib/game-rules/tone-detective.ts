/**
 * tone-detective 的纯规则层：声调烤炉（Tone Bakery）。
 *
 * 玩法：面包师听一个字，判断它是第几声，把面团放进对应火候的烤炉
 * （一声平着念、二声往上扬、三声先降再升、四声一路往下）。
 * 放错一次就烤糊一次，同一个面包可以重来；烤糊次数用完这一局就收摊。
 *
 * ⚠️ 纯函数 / 常量，禁止 React / DOM / 副作用 —— 服务端重放会直接调用。
 */
import { makeRng } from '@/lib/ga-engine';
import { focusFirst } from '@/lib/game-focus';

export type Rng = ReturnType<typeof makeRng>;

export interface ToneWord {
  /** 稳定 id（音节 + 声调），一局内不会重复 */
  id: string;
  /** 不带调的拼音：显示用，也是朗读时借的发音骨架 */
  syl: string;
  tone: 1 | 2 | 3 | 4;
  /** 汉字：TTS 借它发声，声调天然正确 */
  han: string;
  /** 带调号写法，答错时给孩子看 */
  marked: string;
  /** 词义，把声音和意思连起来 */
  meaning: string;
}

// 同一音节不同声调（mā/má/mǎ）刻意留在一起：进阶以上专练同音辨调。
const POOL: ToneWord[] = [
  // ── 第一声 ──
  { id: 'ma1', syl: 'ma', tone: 1, han: '妈', marked: 'mā', meaning: '妈妈' },
  { id: 'ba1', syl: 'ba', tone: 1, han: '八', marked: 'bā', meaning: '八个' },
  { id: 'ta1', syl: 'ta', tone: 1, han: '他', marked: 'tā', meaning: '他们' },
  { id: 'ge1', syl: 'ge', tone: 1, han: '哥', marked: 'gē', meaning: '哥哥' },
  { id: 'shu1', syl: 'shu', tone: 1, han: '书', marked: 'shū', meaning: '书本' },
  { id: 'hua1', syl: 'hua', tone: 1, han: '花', marked: 'huā', meaning: '花朵' },
  { id: 'tian1', syl: 'tian', tone: 1, han: '天', marked: 'tiān', meaning: '天空' },
  { id: 'gao1', syl: 'gao', tone: 1, han: '高', marked: 'gāo', meaning: '高兴' },
  { id: 'xi1', syl: 'xi', tone: 1, han: '西', marked: 'xī', meaning: '西瓜' },
  { id: 'zhong1', syl: 'zhong', tone: 1, han: '中', marked: 'zhōng', meaning: '中国' },
  { id: 'mao1', syl: 'mao', tone: 1, han: '猫', marked: 'māo', meaning: '小猫' },
  { id: 'dong1', syl: 'dong', tone: 1, han: '东', marked: 'dōng', meaning: '东方' },
  // ── 第二声 ──
  { id: 'ma2', syl: 'ma', tone: 2, han: '麻', marked: 'má', meaning: '麻花' },
  { id: 'ba2', syl: 'ba', tone: 2, han: '拔', marked: 'bá', meaning: '拔河' },
  { id: 'ti2', syl: 'ti', tone: 2, han: '提', marked: 'tí', meaning: '提水' },
  { id: 'hu2', syl: 'hu', tone: 2, han: '胡', marked: 'hú', meaning: '胡子' },
  { id: 'niu2', syl: 'niu', tone: 2, han: '牛', marked: 'niú', meaning: '小牛' },
  { id: 'yang2', syl: 'yang', tone: 2, han: '羊', marked: 'yáng', meaning: '山羊' },
  { id: 'lai2', syl: 'lai', tone: 2, han: '来', marked: 'lái', meaning: '回来' },
  { id: 'hong2', syl: 'hong', tone: 2, han: '红', marked: 'hóng', meaning: '红色' },
  { id: 'tian2', syl: 'tian', tone: 2, han: '甜', marked: 'tián', meaning: '甜甜的' },
  { id: 'ren2', syl: 'ren', tone: 2, han: '人', marked: 'rén', meaning: '人们' },
  { id: 'yu2', syl: 'yu', tone: 2, han: '鱼', marked: 'yú', meaning: '小鱼' },
  { id: 'bai2', syl: 'bai', tone: 2, han: '白', marked: 'bái', meaning: '白色' },
  // ── 第三声 ──
  { id: 'ma3', syl: 'ma', tone: 3, han: '马', marked: 'mǎ', meaning: '小马' },
  { id: 'ba3', syl: 'ba', tone: 3, han: '把', marked: 'bǎ', meaning: '一把' },
  { id: 'ni3', syl: 'ni', tone: 3, han: '你', marked: 'nǐ', meaning: '你好' },
  { id: 'hao3', syl: 'hao', tone: 3, han: '好', marked: 'hǎo', meaning: '好吃' },
  { id: 'shui3', syl: 'shui', tone: 3, han: '水', marked: 'shuǐ', meaning: '喝水' },
  { id: 'xiao3', syl: 'xiao', tone: 3, han: '小', marked: 'xiǎo', meaning: '小小的' },
  { id: 'gou3', syl: 'gou', tone: 3, han: '狗', marked: 'gǒu', meaning: '小狗' },
  { id: 'shou3', syl: 'shou', tone: 3, han: '手', marked: 'shǒu', meaning: '小手' },
  // ── 第四声 ──
  { id: 'shu4', syl: 'shu', tone: 4, han: '树', marked: 'shù', meaning: '大树' },
  { id: 'si4', syl: 'si', tone: 4, han: '四', marked: 'sì', meaning: '四个' },
  { id: 'kan4', syl: 'kan', tone: 4, han: '看', marked: 'kàn', meaning: '看见' },
  { id: 'hua4', syl: 'hua', tone: 4, han: '画', marked: 'huà', meaning: '画画' },
  { id: 'cai4', syl: 'cai', tone: 4, han: '菜', marked: 'cài', meaning: '白菜' },
  { id: 'dian4', syl: 'dian', tone: 4, han: '电', marked: 'diàn', meaning: '电灯' },
  { id: 'xia4', syl: 'xia', tone: 4, han: '下', marked: 'xià', meaning: '下来' },
  { id: 'da4', syl: 'da', tone: 4, han: '大', marked: 'dà', meaning: '大象' },
  { id: 'shang4', syl: 'shang', tone: 4, han: '上', marked: 'shàng', meaning: '上面' },
  { id: 'shui4', syl: 'shui', tone: 4, han: '睡', marked: 'shuì', meaning: '睡觉' },
];

/** 四个烤炉 = 四个声调。contour 是五度标记法里的音高走势，画在炉子按钮上。 */
export interface ToneMeta {
  t: 1 | 2 | 3 | 4;
  mark: string;
  label: string;
  contour: string;
  hint: string;
}

export const TONES: ToneMeta[] = [
  { t: 1, mark: 'ā', label: '第一声', contour: '5-5', hint: '平着念，不高不低' },
  { t: 2, mark: 'á', label: '第二声', contour: '3-5', hint: '往上扬，像问「啊？」' },
  { t: 3, mark: 'ǎ', label: '第三声', contour: '2-1-4', hint: '先往下再往上' },
  { t: 4, mark: 'à', label: '第四声', contour: '5-1', hint: '一路往下，又短又快' },
];

export interface ToneBakeLevel {
  name: string;
  title: string;
  tag: string;
  /** 一局要烤几个面包 */
  goal: number;
  /** 能烤糊几次 */
  burns: number;
}

export const TONE_BAKE_LEVELS: ToneBakeLevel[] = [
  { name: '学徒', title: '学徒烤炉', tag: '8 个面包 · 3 次烤糊', goal: 8, burns: 3 },
  { name: '伙计', title: '伙计烤炉', tag: '10 个面包 · 3 次烤糊 · 同音字', goal: 10, burns: 3 },
  { name: '店长', title: '店长烤炉', tag: '12 个面包 · 2 次烤糊 · 同音字', goal: 12, burns: 2 },
];

export const TONE_BASE_SCORE = 12;
export const TONE_STREAK_BONUS = 2;
export const TONE_PERFECT_BONUS = 6;
export const TONE_WIN_BURN_BONUS = 10;

export function normalizeToneLevel(level?: number): 1 | 2 | 3 {
  const n = Math.floor(Number(level) || 1);
  if (n <= 1) return 1;
  if (n >= 3) return 3;
  return 2;
}

export function toneLevelConfig(level?: number): ToneBakeLevel {
  return TONE_BAKE_LEVELS[normalizeToneLevel(level) - 1];
}

export interface ToneBakeRound {
  id: string;
  word: ToneWord;
  /** 点单台词：刻意不写汉字也不写调号，只能靠听 */
  orderLine: string;
}

export function buildToneBakeRun(seed: number, level?: number, focus?: string): ToneBakeRound[] {
  const lv = normalizeToneLevel(level);
  const cfg = TONE_BAKE_LEVELS[lv - 1];
  const rng = makeRng(seed >>> 0 || 1);
  // 入门先把 mā/má/mǎ 这类同音干扰拿掉（听错和没记住分不开），
  // 进阶以上再放回来，专练同音辨调。
  const pool = lv >= 2 ? POOL : POOL.filter((w) => w.syl !== 'ma' || w.tone === 1);
  const rounds = rng
    .shuffle(pool)
    .slice(0, cfg.goal)
    .map((word, i) => ({
      id: word.id + ':' + i,
      word,
      orderLine: '第 ' + (i + 1) + ' 炉：听一听这个字，把面团放进第几声的烤炉。',
    }));
  return focusFirst(rounds, focus ?? '', (r) => toneTag(r.word));
}

/** 全部字表（供测试检查 id 唯一 / 声调与调号一致）。 */
export const TONE_WORDS: ToneWord[] = POOL;

/** 每关最多能交多少次（答对 + 烤糊）；服务端用它挡掉明显伪造的流水。 */
export const MAX_TONE_ACTIONS = 200;

/** 复盘用的题型标签：第几声。 */
export function toneTag(word: ToneWord): string {
  return '第 ' + word.tone + ' 声';
}
