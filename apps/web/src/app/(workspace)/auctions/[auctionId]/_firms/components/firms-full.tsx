/** @module 책임: 펼친 업체 기록 칸을 잇는다 — 고른 품목의 업체 횟수, 최근 공고의 명단, 왼쪽 업체 하나, 오른쪽 등수 표. */
'use client';

import { useDeferredValue, type ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { BoardSegments } from '@/app/(workspace)/auctions/[auctionId]/_components/board-segments';
import { ItemPicker } from '@/app/(workspace)/auctions/[auctionId]/_components/item-picker';
import { NoMatch } from '@/app/(workspace)/auctions/[auctionId]/_components/no-match';
import { ReadFull } from '@/app/(workspace)/auctions/[auctionId]/_components/read-full';
import { useFirmRecords } from '../hooks/use-firm-records';
import { useFirmsView } from '../hooks/use-firms-view';
import { useRankedFirms } from '../hooks/use-ranked-firms';
import type { SchoolBidders } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import { itemPicksText } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { DRAWN_NOTICES, firmGaps } from '../utils/firm-gaps';
import type { ItemCounts } from '../utils/item-counts';
import { RANKED_NOTICES } from '../utils/firm-rows';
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
  bidders,
  rounds,
  counts
}: {
  readonly view: FirmsView;
  readonly bidders: SchoolBidders;
  readonly rounds: readonly Round[];
  readonly counts: ItemCounts;
}) {
  const { notices, firms } = bidders;
  const { listed, table, waiting, failed, retry } = useRankedFirms(bidders, rounds, {
    sort,
    several: items.length !== 1
  });
  // 누른 순서를 먼저 바꾸고 표는 이어서 세운다. 칸이 많은 표를 배치하는 시간이 길어 함께 그리면 누른 단추까지 늦게 바뀐다.
  const drawn = useDeferredValue(table);
  const picked = table.rows.find((row) => row.party === party) ?? firms[0];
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
            mine={table.rows.some((row) => row.party === picked.party && row.mine)}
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
          <NoFirms onReset={changed ? reset : null} />
        ) : (
          <RankBody waiting={waiting} onRetry={failed ? retry : null}>
            <RankTable {...drawn} picked={picked.party} onPick={showFirm} />
          </RankBody>
        )}
      </TileSheet>
    </TileFull>
  );
}

/** 고른 품목에 넣은 업체가 없을 때다. 처음 품목 그대로면 되돌릴 것이 없어 null이다. */
function NoFirms({ onReset }: { readonly onReset: (() => void) | null }) {
  if (onReset !== null) return <NoMatch onReset={onReset} className='h-full' />;
  return (
    <p className='grid h-full place-content-center text-control text-ink-3'>
      이 학교에 넣은 업체가 아직 없어요
    </p>
  );
}

function RankBody({
  waiting,
  onRetry,
  children
}: {
  readonly waiting: boolean;
  /** 명단을 읽지 못했을 때만 있다. */
  readonly onRetry: (() => void) | null;
  readonly children: ReactNode;
}) {
  if (onRetry !== null) return <ReadFailure subject='명단' onRetry={onRetry} />;
  if (waiting) return <Skeleton className='h-80 w-full' />;
  return children;
}
