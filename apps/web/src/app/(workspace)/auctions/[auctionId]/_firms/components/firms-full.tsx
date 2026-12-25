/** @module 책임: 펼친 업체 기록 칸을 잇는다 — 고른 품목의 업체 횟수, 최근 공고의 명단, 왼쪽 업체 하나, 오른쪽 등수 표. */
'use client';

import { useMemo } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { BoardSegments } from '@/app/(workspace)/auctions/[auctionId]/_components/board-segments';
import { ItemPicker } from '@/app/(workspace)/auctions/[auctionId]/_components/item-picker';
import { ReadFull } from '@/app/(workspace)/auctions/[auctionId]/_components/read-full';
import { useFirmRecords } from '../hooks/use-firm-records';
import { useFirmsView } from '../hooks/use-firms-view';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import type { SchoolBidders } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import { itemPicksText } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { useRoundBook } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-round-book';
import { withPoints } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import { DRAWN_NOTICES, firmGaps } from '../utils/firm-gaps';
import type { ItemCounts } from '../utils/item-counts';
import { firmColumns, firmRows, listedFirms, RANKED_NOTICES } from '../utils/firm-rows';
import { FirmRecord } from './firm-record';
import { RankTable } from './rank-table';
import './firms-full.css';

const SHEET = '누가 몇 등이었나';
const SORTS = [
  { value: 'wins', text: '낙찰 많은 순' },
  { value: 'bids', text: '자주 넣은 순' }
] as const;

type FirmsView = ReturnType<typeof useFirmsView>;

export default function FirmsFull() {
  const view = useFirmsView();
  return (
    <ReadFull state={useFirmRecords(view.items)} title={SHEET}>
      {([bidders, [rounds, counts]]) => (
        <FirmsBoard view={view} bidders={bidders} rounds={rounds} counts={counts} />
      )}
    </ReadFull>
  );
}

function FirmsBoard({
  view: { items, sort, party, changed, showItems, sortBy, showFirm, reset },
  bidders: { notices, firms },
  rounds,
  counts
}: {
  readonly view: FirmsView;
  readonly bidders: SchoolBidders;
  readonly rounds: readonly Round[];
  readonly counts: ItemCounts;
}) {
  const { businesses } = useStanding();
  const drawn = useMemo(() => rounds.slice(-DRAWN_NOTICES), [rounds]);
  const { book, waiting, failed, retry } = useRoundBook(
    drawn.toReversed().map(({ auctionId }) => auctionId)
  );
  const listed = useMemo(() => drawn.map((round) => withPoints(round, book)), [drawn, book]);
  const ranked = useMemo(() => listed.slice(-RANKED_NOTICES), [listed]);
  const every = useMemo(() => firmRows(firms, businesses, ranked), [firms, businesses, ranked]);
  const rows = useMemo(() => listedFirms(every, sort), [every, sort]);
  const columns = useMemo(() => firmColumns(ranked, items.length !== 1), [ranked, items]);
  const picked = rows.find((row) => row.party === party) ?? firms[0];
  return (
    <TileFull>
      <TileSide
        description={
          <>
            {items.length === 0 ? '공고' : `${itemPicksText(items)} 공고`} {formatCount(notices)},
            업체를 눌러 보세요
          </>
        }
      >
        {picked === undefined ? null : (
          <FirmRecord
            firm={picked}
            mine={rows.some((row) => row.party === picked.party && row.mine)}
            gaps={waiting || failed ? null : firmGaps(listed, picked.party)}
            recent={rounds.length > DRAWN_NOTICES}
          />
        )}
      </TileSide>
      <TileSheet
        title={
          <>
            {SHEET}
            {notices > RANKED_NOTICES ? (
              <small className='ml-2 text-label font-semibold text-ink-3'>
                최근 {RANKED_NOTICES}건
              </small>
            ) : null}
          </>
        }
        description={
          <div data-slot='firms-tools'>
            <ItemPicker
              countOf={(item) => counts.get(item) ?? 0}
              items={items}
              amount={formatCount(notices)}
              note='이 학교 최근 2년'
              className='bg-press text-ink-1 focus-visible:outline-brand'
              onItems={showItems}
              onReset={reset}
            />
            <BoardSegments label='순서' value={sort} options={SORTS} onPick={sortBy} tone='sheet' />
          </div>
        }
      >
        {picked === undefined ? (
          <div className='grid h-full place-content-center justify-items-center gap-2 text-control text-ink-3'>
            {changed ? (
              <>
                <p>이 조건에 맞는 공고가 없어요</p>
                <Button variant='neutral' size='md' onClick={reset}>
                  초기화
                </Button>
              </>
            ) : (
              <p>이 학교에 넣은 업체가 아직 없어요</p>
            )}
          </div>
        ) : failed ? (
          <ReadFailure subject='명단' onRetry={retry} />
        ) : waiting ? (
          <Skeleton className='h-80 w-full' />
        ) : (
          <RankTable
            columns={columns}
            rows={rows}
            notices={notices}
            picked={picked.party}
            onPick={showFirm}
          />
        )}
      </TileSheet>
    </TileFull>
  );
}
