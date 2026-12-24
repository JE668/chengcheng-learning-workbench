'use client';

import { useState } from 'react';
import { MokoPraiseBanner } from '@/components/study/MokoPraise';
import type { PracticeQuestion } from '@/lib/daily-practice';
import { AnswerOptions, type Praise } from '../AnswerOptions';
import { getQuestionSubject } from '../practice-meta';
import { DialMachine } from '@/components/machines/DialMachine';
import { GrabMachine } from './GrabMachine';
import { machineFor, machineHint, type MachineKind } from './machine-meta';
import { ScaleMachine } from './ScaleMachine';
import { SpellMachine } from './SpellMachine';
import { ToneMachine } from './ToneMachine';

interface QuestMachineProps {
  question: PracticeQuestion;
  selectedIndex: number | undefined;
  praise: Praise | null;
  onChoose: (optionIndex: number) => void;
}

/**
 * 每日一练的「机关台」：按题型派发到拨号盘 / 天平 / 声调轨道 / 字母积木 / 抓萌可。
 * 机关只负责产出选项下标，判定、勇气、连击、上报全部由 page.tsx 的 choose() 统一处理——
 * 所以换机关不会碰到打卡协议与掌握度记录。
 */
export function QuestMachine({ question, selectedIndex, praise, onChoose }: QuestMachineProps) {
  // 不会操作机关的孩子（以及自动化测试）走这条降级路：点按钮选，判定规则完全一致
  const [fallback, setFallback] = useState(false);

  if (fallback) {
    return (
      <>
        <AnswerOptions
          question={question}
          selectedIndex={selectedIndex}
          praise={praise}
          onChoose={onChoose}
        />
        <button
          type="button"
          data-testid="machine-back"
          onClick={() => setFallback(false)}
          className="mt-3 w-full rounded-full bg-white/80 py-2 text-xs font-bold text-[#6b5040] ring-1 ring-[#ecd6c1]"
        >
          ↩ 回到机关玩法
        </button>
      </>
    );
  }

  const kind: MachineKind = machineFor(question);
  const locked = selectedIndex === question.answer;
  const wrong =
    selectedIndex !== undefined && selectedIndex !== -1 && selectedIndex !== question.answer;
  // 答错时用 key 强制机关重挂一次：拨号盘回中间、字母槽清空、音符回原位
  const machineKey = question.id + '|' + String(selectedIndex ?? 'init');

  const body = (() => {
    switch (kind) {
      case 'dial':
        return (
          <DialMachine
            options={question.options}
            locked={locked}
            variant="felt"
            onChoose={onChoose}
          />
        );
      case 'scale':
        return <ScaleMachine question={question} locked={locked} onChoose={onChoose} />;
      case 'tone':
        return <ToneMachine question={question} locked={locked} onChoose={onChoose} />;
      case 'spell':
        return question.kind === 'english' ? (
          <SpellMachine question={question} locked={locked} onChoose={onChoose} />
        ) : (
          <GrabMachine question={question} locked={locked} onChoose={onChoose} />
        );
      default:
        return <GrabMachine question={question} locked={locked} onChoose={onChoose} />;
    }
  })();

  return (
    <div data-testid="quest-machine" data-kind={kind}>
      <p data-testid="machine-hint" className="mt-2 text-center text-[11px] text-[#6b5040]">
        {machineHint(kind)}
      </p>
      <div key={machineKey}>{body}</div>

      {locked && (
        <p
          data-testid="machine-ok"
          className="mt-2 rounded-full bg-[#d9f0e2] py-1 text-center text-sm font-bold text-[#225c48] ring-1 ring-[#9ed1bb]"
        >
          答对啦！{question.explain}
        </p>
      )}
      {wrong && !locked && (
        <p
          data-testid="machine-retry"
          className="mt-2 rounded-full bg-[#ffe3a7] py-1 text-center text-sm font-bold text-[#7a4a00]"
        >
          机关自己弹回来了，再试一次～
        </p>
      )}

      {praise && (
        <MokoPraiseBanner
          subject={getQuestionSubject(question)}
          ok={praise.ok}
          text={praise.text}
        />
      )}

      <button
        type="button"
        data-testid="machine-fallback"
        onClick={() => setFallback(true)}
        className="mt-2 w-full text-center text-[11px] text-[#7b5a44] underline decoration-dotted"
      >
        不会玩这个机关？换成按钮选
      </button>
    </div>
  );
}
