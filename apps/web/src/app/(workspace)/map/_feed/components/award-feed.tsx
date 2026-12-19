/**
 * @module 책임: 공고 지도 왼쪽 판 `내 지역 낙찰 소식`을 그린다 — 판 머리(제목·지난 30일 건수), 기다리는 새 줄 단추, 줄(학교·개찰 시각·낙찰
 * 업체 실명·참가제한지역·낙찰 값)과 들어옴 표지. 줄을 누르면 공고 상세로 간다(확정 시안 A의 `.feed`).
 */
'use client';

import Link from 'next/link';

import type { PrivateWorkspaceScope } from '@/api/account';
import { ForbiddenNotice } from '@/capabilities/account';
import { ArrivedMark, queuedText } from '@/capabilities/live-intake';
import { buildAuctionRoute } from '@/routing/auction';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import { useAwardFeed } from '../hooks/use-award-feed';
import { feedTotalText, presentFeedRows } from '../utils/present-feed';

const TITLE_ID = 'map-feed-title';

export function AwardFeed({ scope }: { readonly scope: PrivateWorkspaceScope }) {
  const read = useAwardFeed(scope);
  return (
    <section
      aria-labelledby={TITLE_ID}
      data-slot='map-feed'
      className='map-feed rounded-panel bg-panel shadow-panel'
    >
      {/* 머리 높이는 단추 칸(h-chip)으로 고정한다 — 기다리는 새 줄 단추가 나타나도 아래 줄이 밀리지 않는다. */}
      <div className='box-content flex h-chip items-center justify-between gap-2 px-4 pt-3 pb-1'>
        <h2 id={TITLE_ID} className='text-label font-bold text-ink-1'>
          내 지역 낙찰 소식
        </h2>
        {read.kind !== 'feed' ? null : read.waiting > 0 ? (
          <Button
            variant='secondary'
            size='sm'
            onClick={() => {
              read.release();
              // 단추가 건수 글로 바뀌어 초점이 사라지지 않게, 끼운 맨 위 줄로 옮긴다.
              requestAnimationFrame(() =>
                document.querySelector<HTMLElement>('[data-slot="map-feed"] .map-feed-row')?.focus()
              );
            }}
          >
            {queuedText('결과', read.waiting)}
          </Button>
        ) : (
          <span className='text-label text-ink-3 tabular-nums'>{feedTotalText(read.response)}</span>
        )}
      </div>
      <FeedBody read={read} />
    </section>
  );
}

function FeedBody({ read }: { readonly read: ReturnType<typeof useAwardFeed> }) {
  switch (read.kind) {
    case 'pending':
      return <FeedSkeletonRows />;
    case 'forbidden':
      return <ForbiddenNotice />;
    case 'failed':
      return <ReadFailure subject='내 지역 낙찰 소식' onRetry={read.retry} />;
    case 'feed': {
      const rows = presentFeedRows(read.response).filter((row) => read.shown.has(row.key));
      const asOf = read.intake.kind === 'ready' ? read.intake.status.asOf : null;
      if (rows.length === 0)
        return <EmptyState title='지난 30일 동안 내 지역에 낙찰된 공고가 없어요' />;
      return (
        <>
          <ul className='map-feed-list'>
            {rows.map((row) => (
              <li key={row.key} data-arrived={read.arrivals.has(row.key) || undefined}>
                <Link
                  href={buildAuctionRoute({ auctionId: row.key })}
                  className='map-feed-row pressable'
                >
                  <span className='map-feed-school'>{row.school}</span>
                  <span className='map-feed-time'>
                    {read.arrivals.has(row.key) ? (
                      <ArrivedMark arrivedAt={read.arrivals.get(row.key) ?? null} asOf={asOf} />
                    ) : (
                      row.time
                    )}
                  </span>
                  <span className='map-feed-fact'>
                    {row.winner === null ? (
                      '어느 업체가 낙찰했는지 알 수 없어요'
                    ) : (
                      <>
                        <b>{row.winner}</b> 낙찰
                      </>
                    )}
                    {' · '}
                    {row.area}
                  </span>
                  <span className='map-feed-value'>{row.value}</span>
                </Link>
              </li>
            ))}
          </ul>
          {/* 이 판은 첫 30줄만 보인다. 머리의 건수가 전부를 말하므로 나머지는 같은 목록을 쪽으로 펼치는 결과 탭으로 잇는다. */}
          {read.response.total > rows.length ? (
            <div className='border-t border-line px-4 py-3'>
              <Link
                href='/results/others'
                className='text-label font-semibold text-brand-strong hover:underline'
              >
                {formatCount(read.response.total)} 모두 보기 ›
              </Link>
            </div>
          ) : null}
        </>
      );
    }
  }
}

export function FeedSkeletonRows() {
  return (
    <div className='flex flex-col gap-3 px-4 pt-2 pb-4' aria-hidden>
      {Array.from({ length: 8 }, (_, index) => (
        <Skeleton key={index} className='h-10 w-full' />
      ))}
    </div>
  );
}
