/**
 * @module 책임: 오늘 수집 머리 띠 — 오늘 새 공고(답 숫자)·받은 개찰 결과 두 숫자와 갈래마다의 수집 상태 글, 자동 반영 멈춤 단추 — 를 그린다.
 */
'use client';

import { IntakeLaneText } from '@/capabilities/live-intake';
import { AnswerNumber } from '@/shared/ui/answer-number';
import { Icons } from '@/shared/ui/icons';
import { Toggle } from '@/shared/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

import type { TodaySummaryView } from '../utils/present-today-summary';

const PAUSE_LABEL = '자동 반영 멈춤';

export function TodaySummary({
  view,
  onTogglePause
}: {
  readonly view: TodaySummaryView;
  readonly onTogglePause: () => void;
}) {
  return (
    <section
      aria-label='오늘 수집'
      className='today-head relative flex flex-wrap items-center gap-x-10 gap-y-3 rounded-panel bg-panel px-5 py-4 shadow-panel'
    >
      {/* 두 칸은 폭을 고정한다 — `마지막 수집 N분 전`이 분마다 바뀌어 글 폭이 달라져도 옆 칸이 밀리지 않는다(CLS 0). */}
      <div className='flex w-72 max-w-full min-w-0 flex-col gap-1'>
        <span className='text-table text-ink-2'>오늘 새 공고</span>
        <AnswerNumber value={view.notices.count} />
        <IntakeLaneText lane={view.notices.header.lane} />
      </div>
      <div className='flex w-72 max-w-full min-w-0 flex-col gap-1'>
        <span className='text-table text-ink-2'>받은 개찰 결과</span>
        <AnswerNumber value={view.results.count} size='second' className='min-h-10 items-end' />
        <IntakeLaneText lane={view.results.header.lane} />
      </div>
      <Tooltip>
        <TooltipTrigger
          render={
            <Toggle
              size='sm'
              aria-label={PAUSE_LABEL}
              pressed={view.paused}
              onPressedChange={onTogglePause}
              className='ml-auto shrink-0 self-start max-sm:absolute max-sm:top-4 max-sm:right-4'
            />
          }
        >
          {view.paused ? <Icons.play aria-hidden /> : <Icons.pause aria-hidden />}
        </TooltipTrigger>
        <TooltipContent variant='kit'>{view.pauseHint}</TooltipContent>
      </Tooltip>
    </section>
  );
}
