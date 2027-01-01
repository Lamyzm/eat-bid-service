/**
 * @module 책임: 새 공고와 결과가 섞인 목록 하나를 그린다. 맨 위를 보고 있으면 새 묶음이 위에 붙고, 읽는 중이면 `새로 들어온 N건 보기` 단추 뒤에서 기다려 보던 줄이
 * 밀리지 않는다. 지난 날의 목록이면 그 날짜가 맨 위에 붙어 있고, 오늘 소식이 들어오면 고른 조건에 한 건도 없어도 단추로 알린다.
 */
'use client';

import { memo, useDeferredValue, useLayoutEffect, useRef } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { ArrivingList } from '@/shared/ui/arriving-list';
import { Button } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { FlowText } from '@/shared/ui/flow-number';
import { Skeleton } from '@/shared/ui/skeleton';

import { useAuctionRoute } from '@/app/(workspace)/home/_hooks/use-auction-route';
import { dayTitle } from '@/app/(workspace)/home/_utils/kst-text';
import type { EarlierGroups, FeedRead, FeedState } from '../hooks/use-feed';
import { useGrowingGroups } from '../hooks/use-growing-groups';
import { useHeldGroups } from '../hooks/use-held-groups';
import { emptyNewsText } from '../utils/news';
import { groupKey } from '../utils/present-feed';
import { FeedEnd } from './feed-end';
import { FeedGroup } from './feed-group';

const SCROLL = '[data-slot=tile-sheet-scroll]';

export function FeedList(latest: FeedState) {
  // 기다리던 답이 오면 목록은 지역 타일 다음 그리기에서 붙인다. 타일은 서자마자 제 자리를 재는데, 목록이 함께 붙으면 목록까지 재느라 화면이 멈춘다.
  const state = useDeferredValue(latest);
  const area = useRef<HTMLDivElement>(null);
  useTopOnNewScope(area, state.read.kind === 'ready' ? scopeOf(state.read.value) : null);
  return (
    <div ref={area} data-slot='feed'>
      <FeedBody {...state} />
    </div>
  );
}

/** 미룬 목록이 아직 앞의 것이면 다시 그리지 않는다. */
const FeedBody = memo(function FeedBody({ read, earlier }: FeedState) {
  switch (read.kind) {
    case 'pending':
      return <FeedSkeleton />;
    case 'failed':
      return <ReadFailure subject='오늘 소식' onRetry={read.retry} />;
    case 'ready':
      return (
        <HeldFeed
          key={scopeOf(read.value)}
          latest={read.value}
          refreshing={read.refreshing}
          earlier={earlier}
        />
      );
  }
});

function scopeOf({ asked: { kind, sido, sigungus } }: FeedRead): string {
  return [kind, sido, ...sigungus].join('/');
}

/** 조건을 바꾼 목록은 맨 위부터 보인다. 공고에 다녀왔을 때는 같은 목록이라 보던 자리에 그대로 둔다. */
function useTopOnNewScope(
  area: { readonly current: HTMLElement | null },
  scope: string | null
): void {
  const last = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (scope === null || scope === last.current) return;
    if (last.current !== null) area.current?.closest(SCROLL)?.scrollTo({ top: 0 });
    last.current = scope;
  }, [area, scope]);
}

function HeldFeed({
  latest,
  refreshing,
  earlier
}: {
  readonly latest: FeedRead;
  /** 조건을 바꿔 새 목록을 받는 중이다. */
  readonly refreshing: boolean;
  readonly earlier: EarlierGroups | null;
}) {
  const { drawn, isTurned, shown, waiting, added, showWaiting, topRef, listRef, hover } =
    useHeldGroups(latest);
  const { asked, groups, listedDay, today } = drawn;
  const auctionRoute = useAuctionRoute();
  const grownGroups = useGrowingGroups(shown);
  const isAllGrown = grownGroups.length === shown.length;
  const arrived = waiting > 0 ? waiting : added;
  const isPast = listedDay !== today;
  return (
    <div
      ref={listRef}
      data-live-region
      aria-busy={refreshing || !isAllGrown}
      className={cn('transition-opacity', refreshing && 'opacity-60')}
      {...hover}
    >
      <div ref={topRef} aria-hidden className='h-px' />
      {/* 알림 자리는 그대로 두고 글만 새로 만든다. 자리째 새로 생기면 읽기 도구가 처음부터 든 글을 읽지 않는다. */}
      <p role='status' className='sr-only'>
        <span key={groups[0]?.arrivedAt}>
          {arrived === 0 ? '' : `새로 들어온 ${formatCount(arrived)}`}
        </span>
      </p>
      {waiting > 0 || isTurned ? (
        <div data-slot='feed-waiting'>
          <Button
            variant='default'
            size='md'
            className='rounded-full shadow-md max-lg:h-11'
            onClick={(event) => {
              showWaiting();
              const scroll = event.currentTarget.closest<HTMLElement>(SCROLL);
              scroll?.scrollTo({ top: 0 });
              scroll?.focus({ preventScroll: true });
            }}
          >
            <FlowText>
              {waiting > 0 ? `새로 들어온 ${formatCount(waiting)} 보기` : '오늘 소식 보기'}
            </FlowText>
          </Button>
        </div>
      ) : null}
      {/* 오늘 들어온 소식이 하나도 없는 날이다. 어느 날의 소식인지 먼저 말한다. */}
      {isPast ? (
        <h4 data-slot='feed-day' className='text-subhead font-bold text-ink-1'>
          {dayTitle(listedDay)}
        </h4>
      ) : null}
      <ArrivingList>
        {shown.length === 0 ? (
          // 새 지역을 받는 동안에는 앞 지역이 비었다는 글을 숨긴다. 자리는 그대로 둔다.
          <p className={cn('px-5 py-6 text-control text-ink-3', refreshing && 'invisible')}>
            {emptyNewsText(asked.kind ?? 'all', isPast)}
          </p>
        ) : (
          // `days`에 새 객체를 만들어 넘기면 이미 붙은 묶음까지 매번 다시 그린다.
          grownGroups.map((group) => (
            <FeedGroup
              key={groupKey(group)}
              group={group}
              asked={asked}
              days={drawn}
              auctionRoute={auctionRoute}
            />
          ))
        )}
      </ArrivingList>
      {/* 보던 날의 목록을 그대로 두는 동안에는 새 목록의 뒤를 잇지 않는다. 받은 묶음을 다 그리기 전에도 잇지 않는다. 짧게 그린 목록의 끝이 먼저 보여 다음 묶음까지 받아 버린다. */}
      {earlier !== null && !isTurned && isAllGrown ? <FeedEnd {...earlier} /> : null}
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div aria-busy='true' data-slot='feed-group'>
      <div data-slot='feed-group-head'>
        <Skeleton className='h-6 w-32' />
      </div>
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <div key={row} data-slot='feed-row'>
          <Skeleton className='h-5 w-3/5' />
          <Skeleton className='mt-1.5 h-4 w-2/5' />
        </div>
      ))}
    </div>
  );
}
