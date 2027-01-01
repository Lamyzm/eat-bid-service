/**
 * @module 책임: 통화하며 보는 칸을 그린다. 읽을 글, 차례, 상대가 한 말의 단추를 놓고 누른 것에 맞는 글로 바꾼다(#1693).
 */
'use client';

import { useId } from 'react';

import type { OperatorCallResult, OperatorCallScript } from '@/api/operator-calls';
import { CALL_RESULT_TEXT } from '@/app/(admin)/admin/firms/_call-list/utils/contact-text';
import { fillScript, type ScriptValues } from '@/app/(admin)/admin/firms/_script/utils/fill-script';
import { Button } from '@/shared/ui/button';
import { Segments } from '@/shared/ui/segments';

import { speechAt, stepName, type TalkPosition } from '../utils/talk-position';
import { SpeechTile, TALK_STACK } from './speech-tile';

const MAIN =
  'h-11 w-full min-w-0 bg-tile-mark text-subhead text-(--eb-tile-blue) hover:bg-tile-sub focus-visible:ring-tile-sub';
const SIDE =
  'h-11 w-full min-w-0 bg-(--eb-tile-blue-action) text-subhead text-tile-ink hover:bg-(--eb-tile-blue-action-hover) focus-visible:ring-tile-sub';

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
  return (
    <div className={TALK_STACK}>
      <SpeechTile
        heading={speech.kind === 'reply' ? `“${speech.heading}”` : speech.heading}
        parts={fillScript(speech.text, values)}
        actions={
          speech.kind === 'reply' ? (
            <>
              {speech.result === null ? null : <EndButton result={speech.result} onEnd={onEnd} />}
              <Button
                className={speech.result === null ? MAIN : SIDE}
                onClick={() => onMove({ step, reply: null })}
              >
                {speech.back}번으로 돌아가기
              </Button>
            </>
          ) : speech.last ? (
            <EndButton result='record-sent' onEnd={onEnd} />
          ) : (
            <Button className={MAIN} onClick={() => onMove({ step: step + 1, reply: null })}>
              다음
            </Button>
          )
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

function EndButton({
  result,
  onEnd
}: {
  readonly result: OperatorCallResult;
  readonly onEnd: (result: OperatorCallResult) => void;
}) {
  return (
    <Button className={MAIN} onClick={() => onEnd(result)}>
      {CALL_RESULT_TEXT[result]}
    </Button>
  );
}
