/**
 * @module 책임: 오늘 수집 머리 띠 — 오늘 새 공고(답 숫자)·받은 개찰 결과 두 숫자와 판 전체의 수집 상태 한 줄, 자동 반영 멈춤 단추 — 를 그린다.
 */
'use client';

import { IntakeLaneText } from '@/capabilities/live-intake';
import { cn } from '@/shared/lib/cn';
import { AnswerNumber } from '@/shared/ui/answer-number';
import { Icons } from '@/shared/ui/icons';
import { Toggle } from '@/shared/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

import type { TodaySummaryView } from '../utils/present-today-summary';

const PAUSE_LABEL = '자동 반영 멈춤';

/**
 * 좁은 폭에서는 늦음 글(`수집 늦음 마지막 수집 2시간 전 eaT에서 확인`)이 한 줄에 다 들어가지 않는다. 다른 화면 머리는 한 줄로 자르지만
 * 여기서는 늦은 까닭이 읽혀야 하므로 줄을 바꾼다 — 보통·수집 중 글은 한 줄에 들어가 높이가 그대로다.
 */
const LANE_WRAP = '[&_.truncate]:overflow-visible [&_.truncate]:whitespace-normal [&>span]:flex-wrap';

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
      className='today-head relative flex flex-wrap items-center gap-x-8 gap-y-3 rounded-panel bg-panel px-5 py-4 shadow-panel'
    >
      {/* 숫자 칸은 최소 폭을 둔다 — 건수가 한 자리에서 두 자리로 늘어도 옆 상태 글이 밀리지 않는다. */}
      <div className='flex min-w-24 flex-col gap-1'>
        <span className='text-table text-ink-2'>오늘 새 공고</span>
        <AnswerNumber value={view.notices.count} />
      </div>
      <div className='flex min-w-24 flex-col gap-1'>
        <span className='text-table text-ink-2'>받은 개찰 결과</span>
        <AnswerNumber value={view.results.count} size='second' className='min-h-10 items-end' />
      </div>
      {/* 상태 글은 두 숫자 옆에 한 번만 둔다(core9). 글이 분마다 바뀌어도 오른쪽은 멈춤 단추뿐이라 밀리는 것이 없다(CLS 0). */}
      <div className={cn('flex min-w-0 items-center gap-2 self-center', LANE_WRAP)}>
        {view.lane.kind === 'collecting' ? (
          <span aria-hidden='true' className='size-1.5 shrink-0 rounded-full bg-ink-1' />
        ) : null}
        <IntakeLaneText lane={view.lane} />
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
