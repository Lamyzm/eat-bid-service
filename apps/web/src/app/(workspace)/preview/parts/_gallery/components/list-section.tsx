/**
 * @module 책임: 부품 미리보기의 판 머리·날짜 머리(제 안에서 스크롤하는 목록 판)·빈 상태와 대기 상태·어두운 툴팁을 상태에 맞춰 시안 예시로 그린다.
 */
'use client';

import { Button } from '@/shared/ui/button';
import { DayHeading, DayHeadingSkeleton } from '@/shared/ui/day-heading';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';
import { PanelHeading } from '@/shared/ui/panel-heading';
import { Skeleton } from '@/shared/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

import { PREVIEW_DAYS, PREVIEW_SCHOOLS } from '../utils/preview-samples';
import type { PreviewState } from '../utils/preview-search';

const PANEL = 'grid content-start gap-4 rounded-summary bg-panel p-7 shadow-panel';

function DayList({ state }: { readonly state: PreviewState }) {
  if (state === 'failed')
    return <ReadFailure subject='개찰' art={{ kind: 'icon', icon: 'inbox' }} />;
  if (state === 'empty')
    return (
      <EmptyState
        art={{ kind: 'figure', figure: 'hot-beverage' }}
        title='청솔푸드는 이번 달 넣은 공고가 없어요'
        description='넣을 공고에서 이 사업장 공고를 골라 보세요'
      />
    );
  return (
    <div className='h-80 overflow-y-auto'>
      {PREVIEW_DAYS.map((day) => (
        <section key={day.key} aria-labelledby={`day-${day.key}`}>
          {state === 'loading' ? (
            <DayHeadingSkeleton />
          ) : (
            <DayHeading id={`day-${day.key}`} title={day.title} meta={day.meta} />
          )}
          <ul>
            {PREVIEW_SCHOOLS.slice(0, day.rows).map((school) => (
              <li
                key={school}
                className='flex h-14 items-center border-b border-line text-label font-bold text-ink-1'
              >
                {state === 'loading' ? <Skeleton className='h-4 w-32' /> : school}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function ListSection({ state }: { readonly state: PreviewState }) {
  const note =
    state === 'loading' ? (
      <Skeleton className='inline-block h-4 w-16 align-middle' />
    ) : state === 'failed' ? undefined : state === 'empty' ? (
      '0건'
    ) : (
      '이번 주 3건'
    );
  return (
    <div className='grid gap-4 xl:grid-cols-3'>
      <section aria-labelledby='preview-timeline' className={PANEL}>
        <PanelHeading id='preview-timeline' title='이번 달 내 개찰' more={{ href: '/results' }} />
        <DayList state={state} />
      </section>
      <section aria-labelledby='preview-due' className={PANEL}>
        <PanelHeading
          id='preview-due'
          title='마감 임박 넣을 공고'
          note={note}
          more={{ href: '/work' }}
        />
        <PanelHeading
          as='h3'
          title='eatbid 값이었다면 낙찰된 공고가 아주 많은 사업장의 긴 판 제목'
          note='청솔푸드 외 11곳 · 2026년 11월 1일부터 11월 30일까지'
          more={{ href: '/results' }}
        />
        <EmptyState
          size='compact'
          art={{ kind: 'icon', icon: 'inbox' }}
          title='이 기간에는 eatbid 값이었다면 낙찰된 공고가 없어요'
        />
      </section>
      <section aria-labelledby='preview-wait' className={PANEL}>
        <PanelHeading id='preview-wait' title='명단' note='이번 공고' />
        <EmptyState
          tone='waiting'
          art={{ kind: 'icon', icon: 'inbox' }}
          title='명단을 기다리는 중이에요'
          description='명단은 보통 개찰 뒤 21~24분에 나와요.'
        />
        <div className='flex items-center gap-3'>
          <Tooltip>
            <TooltipTrigger
              render={<Button variant='neutral' size='md' className='cursor-pointer' />}
            >
              툴팁 보기
            </TooltipTrigger>
            <TooltipContent>11월 · 넣은 194 · 낙찰 3</TooltipContent>
          </Tooltip>
          <span className='text-table text-ink-3'>
            마우스를 올리거나 초점을 두면 어두운 말풍선이 떠요
          </span>
        </div>
      </section>
    </div>
  );
}
