/**
 * @module 책임: 개찰 뒤 첫 판 — 답 숫자 `낙찰 값 90.048%`, 범례(다른 업체 점은 기본 꺼짐), 범위 밖 업체 한 줄, 값이 놓인 자리 그림 — 을 그린다.
 */
'use client';

import { useState } from 'react';

import { PAST_VALUE_LABEL } from '@/entities/auction-ledger/utils/ledger-score-words';
import { formatCount } from '@/shared/lib/number-format';
import { AnswerNumber } from '@/shared/ui/answer-number';
import { Toggle } from '@/shared/ui/toggle';

import type { PairedHighlight } from '../hooks/use-paired-highlight';
import type { ValuePlaceView } from '../utils/post-view';
import { ValuePlacePlot } from './value-place-plot';

function Swatch({ className }: { readonly className: string }) {
  return (
    <svg viewBox='0 0 10 10' className='size-2.5' aria-hidden='true'>
      <circle cx={5} cy={5} r={3.5} strokeWidth={1.5} className={className} />
    </svg>
  );
}

export function ValuePlacePanel({
  view,
  highlight,
  outcomeText
}: {
  readonly view: ValuePlaceView;
  readonly highlight: PairedHighlight;
  /** 낙찰이 아니면(유찰·결과 모름) 답 숫자 대신 말할 한 줄이다. */
  readonly outcomeText: string;
}) {
  const [showOthers, setShowOthers] = useState(false);
  const hasShown = view.marks.some((mark) => mark.kind === 'shown');
  return (
    <section
      aria-labelledby='value-place-title'
      data-slot='value-place-panel'
      className='grid gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='grid gap-1'>
        {/* 제목은 사장님 말로 무엇을 보는지만 말하고 단위는 작게 따로 둔다(#1136). 명단 대기 판도 같은 줄이라 판이 바뀌어도 높이가 같다. */}
        <div className='flex flex-wrap items-baseline gap-x-2'>
          <h2 id='value-place-title' className='text-table font-semibold text-ink-1'>
            업체들이 넣은 값
          </h2>
          <span className='text-label text-ink-3'>단위: 기초금액 대비 %</span>
        </div>
        {/* 답 줄과 범례 줄의 높이는 명단 대기 판(`roster-waiting.tsx`)과 같다 — 명단이 들어와 판이 바뀌어도 아래가 밀리지 않게. */}
        <div className='flex min-h-10 items-baseline gap-2'>
          <span className='text-table text-ink-2'>낙찰 값</span>
          <AnswerNumber
            value={
              view.winningText === null
                ? { kind: 'empty', reason: outcomeText }
                : { kind: 'value', number: view.winningText.slice(0, -1), unit: '%' }
            }
          />
        </div>
      </div>
      <div className='flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-table text-ink-2'>
        <span className='inline-flex items-center gap-1.5'>
          <Swatch className='fill-ink-1 stroke-ink-1' />
          낙찰
        </span>
        <span className='inline-flex items-center gap-1.5'>
          <Swatch className='fill-panel stroke-ink-1' />내 값
        </span>
        {hasShown ? (
          <span className='inline-flex items-center gap-1.5'>
            <Swatch className='fill-brand stroke-brand' />
            {PAST_VALUE_LABEL}
          </span>
        ) : null}
        <Toggle variant='legend' pressed={showOthers} onPressedChange={setShowOthers}>
          <Swatch className='fill-ink-3 stroke-ink-3' />
          다른 업체 {formatCount(view.others.length, '곳')}
        </Toggle>
      </div>
      <p className='min-h-5 text-table text-ink-3'>{view.outsideText ?? ''}</p>
      <ValuePlacePlot
        view={view}
        showOthers={showOthers}
        highlight={highlight}
        label='이 공고 명단 값과 내 값이 하한선·낙찰 값 둘레에 놓인 자리'
      />
    </section>
  );
}
