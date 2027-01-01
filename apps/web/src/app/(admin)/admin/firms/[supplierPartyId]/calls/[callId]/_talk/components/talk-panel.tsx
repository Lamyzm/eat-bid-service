/**
 * @module 책임: 통화하며 보는 칸을 그린다. 읽을 글, 차례, 상대가 한 말의 단추를 놓고 누른 것에 맞는 글로 바꾼다(#1693).
 */
'use client';

import { useId, useRef } from 'react';
import { flushSync } from 'react-dom';

import type { OperatorCallResult, OperatorCallScript } from '@/api/operator-calls';
import { CALL_RESULT_TEXT } from '@/app/(admin)/admin/firms/_call-list/utils/contact-text';
import { fillScript, type ScriptValues } from '@/app/(admin)/admin/firms/_script/utils/fill-script';
import { Button } from '@/shared/ui/button';
import { Segments } from '@/shared/ui/segments';

import { speechAt, stepName, type Speech, type TalkPosition } from '../utils/talk-position';
import { SpeechTile, TALK_STACK } from './speech-tile';

const MAIN =
  'h-11 w-full min-w-0 bg-tile-mark text-subhead text-(--eb-tile-blue) hover:bg-tile-sub focus-visible:ring-tile-sub';
const SIDE =
  'h-11 w-full min-w-0 bg-(--eb-tile-blue-action) text-subhead text-tile-ink hover:bg-(--eb-tile-blue-action-hover) focus-visible:ring-tile-sub';

/** 읽는 글 아래의 단추 하나다. */
interface Act {
  readonly label: string;
  readonly press: () => void;
}

interface TalkPanelProps {
  readonly script: OperatorCallScript;
  readonly values: ScriptValues;
  readonly position: TalkPosition;
  readonly onMove: (position: TalkPosition) => void;
  /** 통화를 끝내는 말이다. 남길 결과를 함께 넘긴다. */
  readonly onEnd: (result: OperatorCallResult) => void;
}

export function TalkPanel({ script, values, position, onMove, onEnd }: TalkPanelProps) {
  const id = useId();
  const speech = speechAt(script, position);
  const { step } = position;
  const heading = useRef<HTMLHeadingElement>(null);
  const end = (result: OperatorCallResult): Act => ({
    label: CALL_RESULT_TEXT[result],
    press: () => onEnd(result)
  });
  const [main, side] = acts(speech, {
    next: { label: '다음', press: () => onMove({ step: step + 1, reply: null }) },
    end,
    backTo: (at) => ({
      label: `${at}번으로 돌아가기`,
      press: () => {
        // 누른 단추가 사라질 수 있다. 돌아온 글의 제목에서 이어 읽게 한다.
        flushSync(() => onMove({ step, reply: null }));
        heading.current?.focus({ preventScroll: true });
      }
    })
  });
  return (
    <div className={TALK_STACK}>
      <SpeechTile
        headingRef={heading}
        heading={speech.kind === 'reply' ? `“${speech.heading}”` : speech.heading}
        parts={fillScript(speech.text, values)}
        actions={
          <>
            {/* 차례가 바뀌어도 같은 단추라 글만 바뀐다. 키보드로 이어 누르던 자리를 잃지 않는다. */}
            <Button className={MAIN} onClick={main.press}>
              {main.label}
            </Button>
            {side === undefined ? null : (
              <Button className={SIDE} onClick={side.press}>
                {side.label}
              </Button>
            )}
          </>
        }
      />
      <Segments
        label='통화 순서'
        size='lg'
        options={script.steps.map(({ title }, index) => ({
          value: String(index),
          label: stepName(index, title)
        }))}
        value={position.reply === null ? String(step) : null}
        onPick={(picked) => onMove({ step: Number(picked), reply: null })}
        className='w-full shrink flex-wrap *:grow'
      />
      {script.replies.length === 0 ? null : (
        <div role='group' aria-labelledby={`${id}-heard`} className='grid gap-2'>
          <h2 id={`${id}-heard`} className='pt-0.5 text-control font-bold'>
            상대가 이렇게 말하면
          </h2>
          <div className='flex flex-wrap gap-1.5'>
            {script.replies.map(({ heard }, index) => (
              <Button
                key={index}
                variant='outline'
                aria-pressed={position.reply === index}
                onClick={() => onMove({ step, reply: index })}
                className='h-auto min-h-11 max-w-full grow px-3 py-2 text-control break-keep whitespace-normal aria-pressed:border-ink-1 aria-pressed:bg-ink-1 aria-pressed:text-panel'
              >
                {heard}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** 첫째가 주 단추다. */
function acts(
  speech: Speech,
  {
    next,
    end,
    backTo
  }: {
    readonly next: Act;
    readonly end: (result: OperatorCallResult) => Act;
    readonly backTo: (step: number) => Act;
  }
): readonly [main: Act, side?: Act] {
  switch (speech.kind) {
    case 'reply':
      return speech.result === null
        ? [backTo(speech.back)]
        : [end(speech.result), backTo(speech.back)];
    case 'step':
      return [speech.last ? end('record-sent') : next];
  }
}
