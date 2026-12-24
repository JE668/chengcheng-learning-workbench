'use client';

/**
 * 🔍 说得对不对：三个小问题各一组关键词，说到就打勾。
 *
 * 和说话体检并排放在「看图说话」里：左边管内容，右边管声音。
 * 没有语音识别时，家长手记的文字同样能分析 —— 分析函数是纯的，不在乎文本来源。
 */
import { contentVerdict, scoreTalkContent, type TalkKeywordGroup } from '@/lib/speech-content';

export interface TalkContentPanelProps {
  /** 待分析的文本：识别结果优先，没有识别就用家长手记 */
  text: string;
  groups: TalkKeywordGroup[];
  /** true = 语音识别听到的；false = 手记/文字 */
  fromSpeech: boolean;
  /** 识别进行中 */
  checking?: boolean;
}

export function TalkContentPanel({
  text,
  groups,
  fromSpeech,
  checking = false,
}: TalkContentPanelProps) {
  const content = scoreTalkContent(text, groups);
  const hasText = content.normalized.length > 0;

  return (
    <div
      data-testid="talk-content"
      className="mt-4 rounded-2xl bg-white/80 p-3 text-left ring-1 ring-amber-200"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-black text-[#5b4032]">🔍 说得对不对</p>
        <span data-testid="talk-clauses" className="text-xs font-bold text-[#6b5040] tabular-nums">
          {checking ? '正在听…' : '说了 ' + content.clauses + ' 句'}
        </span>
      </div>

      {hasText ? (
        <>
          <div className="mt-2 flex items-center gap-2">
            <span data-testid="talk-content-stars" data-stars={content.stars} className="text-lg">
              {'⭐'.repeat(content.stars) + '☆'.repeat(3 - content.stars)}
            </span>
            <span data-testid="talk-content-verdict" className="text-sm font-black text-[#5b4032]">
              {contentVerdict(content)}
            </span>
          </div>
          <ul className="mt-2 space-y-1">
            {groups.map((g, i) => (
              <li
                key={g.question}
                data-testid={'talk-hit-' + i}
                data-hit={content.hits[i] ? '1' : '0'}
                className={
                  'flex items-start gap-1.5 text-xs ' +
                  (content.hits[i] ? 'text-[#2f6b55]' : 'text-[#6b5040]')
                }
              >
                <span aria-hidden>{content.hits[i] ? '✅' : '⬜'}</span>
                <span>{g.question}</span>
              </li>
            ))}
          </ul>
          <ul className="mt-2 space-y-1">
            {content.tips.map((tip, i) => (
              <li key={i} data-testid={'talk-content-tip-' + i} className="text-xs text-[#6b5040]">
                · {tip}
              </li>
            ))}
          </ul>
          <p data-testid="talk-heard" className="mt-2 text-[11px] text-[#6b5040] break-all">
            {fromSpeech ? '我听到的是：' : '记下来的话：'}
            {content.normalized}
          </p>
        </>
      ) : (
        <p data-testid="talk-content-hint" className="mt-2 text-xs text-[#6b5040]">
          {checking
            ? '正在听你说，说完点「停止录音」再来看结果。'
            : '录完会自动检查；也可以让爸爸妈妈把你说的话记在下面，一样能检查。'}
        </p>
      )}
    </div>
  );
}
