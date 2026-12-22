/**
 * @module 책임: 날짜 머리 미리보기 한 장 — 제 안에서 스크롤하는 목록 판에 날짜 머리 셋을 두어, 목록을 내릴 때 머리가 위에 따라붙고 읽는 중
 * 뼈대와 다 읽은 머리의 높이가 같은지 본다(#1177).
 */
'use client';

import { Card } from '@/shared/ui/card';
import { DayHeading, DayHeadingSkeleton } from '@/shared/ui/day-heading';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';
import { PanelHeading } from '@/shared/ui/panel-heading';
import { Skeleton } from '@/shared/ui/skeleton';

import { PreviewFrame } from '@/app/(workspace)/preview/parts/_components/preview-frame';
import { usePreviewSearch } from '@/app/(workspace)/preview/parts/_hooks/use-preview-search';
import {
  PREVIEW_DAYS,
  PREVIEW_SCHOOLS
} from '@/app/(workspace)/preview/parts/_utils/preview-samples';
import { PREVIEW_PARTS } from '@/app/(workspace)/preview/parts/_utils/preview-parts';

export function DayHeadingPreview() {
  const { state, long, businesses } = usePreviewSearch();
  const scope = long
    ? ` · ${businesses[0]?.name ?? ''} 외 ${Math.max(0, businesses.length - 1)}곳`
    : '';
  return (
    <PreviewFrame part={PREVIEW_PARTS[3]}>
      <Card variant='kit' className='grid max-w-read gap-4 p-7'>
        <PanelHeading title='이번 달 내 개찰' more={{ href: '/results' }} />
        {state === 'failed' ? (
          <ReadFailure subject='개찰' art={{ kind: 'icon', icon: 'inbox' }} />
        ) : state === 'empty' ? (
          <EmptyState
            art={{ kind: 'figure', figure: 'hot-beverage' }}
            title='이번 달 넣은 공고가 없어요'
            description='넣을 공고에서 이 사업장 공고를 골라 보세요'
          />
        ) : (
          <div className='h-80 overflow-y-auto'>
            {PREVIEW_DAYS.map((day) => (
              <section key={day.key} aria-labelledby={`day-${day.key}`}>
                {state === 'loading' ? (
                  <DayHeadingSkeleton />
                ) : (
                  <DayHeading
                    id={`day-${day.key}`}
                    title={day.title}
                    meta={`${day.meta}${scope}`}
                  />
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
        )}
      </Card>
    </PreviewFrame>
  );
}
