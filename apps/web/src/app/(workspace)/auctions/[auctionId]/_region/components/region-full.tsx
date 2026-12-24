/** @module 책임: 펼친 지역 낙찰률 칸을 잇는다 — 왼쪽 분석 조건, 오른쪽 분포와 달마다의 보기, 머리의 건수와 문장. */
'use client';

import { useMemo, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { BoardSegments } from '@/app/(workspace)/auctions/[auctionId]/_components/board-segments';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import type { ReadState } from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { useMonthPick } from '../hooks/use-month-pick';
import { useReference, type Reference } from '../hooks/use-reference';
import { useMonths, useSpread } from '../hooks/use-region-read';
import { useRegionView, type RegionChart } from '../hooks/use-region-view';
import type { MarketShape } from '../utils/bars';
import {
  changedCount,
  firstCondition,
  marketQuery,
  type RegionCondition
} from '../utils/condition';
import { monthSentence, type MarketMonth } from '../utils/months';
import { spreadSentence } from '../utils/spread';
import { ConditionColumn } from './condition-column';
import { MonthStage } from './month-stage';
import { SpreadChart } from './spread-chart';
import './region-full.css';

const CHARTS: readonly { readonly value: RegionChart; readonly text: string }[] = [
  { value: 'spread', text: '분포' },
  { value: 'mean', text: '월 평균선' },
  { value: 'box', text: '월별 분포' }
];

/** 조건을 바꿔 새 답을 받는 동안 앞 숫자와 그림을 함께 흐린다. */
const STALE = 'transition-opacity aria-busy:opacity-50';

const NO_MONTHS: readonly MarketMonth[] = [];

export default function RegionFull() {
  const { notice, reads } = useAuctionScope();
  const first = useMemo(() => firstCondition(notice), [notice]);
  if (first === null || reads.market === null) return null;
  return <RegionBoard first={first} />;
}

function RegionBoard({ first }: { readonly first: RegionCondition }) {
  const { notice, reads } = useAuctionScope();
  const { condition, change, chart, showChart } = useRegionView(first);
  const query = useMemo(
    () => (reads.market === null ? null : marketQuery(reads.market, condition, notice.baseAmount)),
    [reads.market, condition, notice.baseAmount]
  );
  const reference = useSameReference(condition.floorRate);
  const spread = useSpread(chart === 'spread' ? query : null, reference?.rate.text ?? null);
  const months = useMonths(chart === 'spread' ? null : query, condition);
  const month = useMonthPick(months.kind === 'ready' ? months.value : NO_MONTHS);
  if (query === null) return null;
  const reset = changedCount(condition, first) === 0 ? null : () => change(first);
  const head = chart === 'spread' ? spreadHead(spread, reference) : monthHead(months, month.active);
  return (
    <TileFull>
      <ConditionColumn first={first} condition={condition} query={query} onChange={change} />
      <TileSheet
        title={
          <span aria-busy={head.refreshing} className={STALE}>
            {head.total === null ? '낙찰' : `낙찰 ${formatCount(head.total)}`}
          </span>
        }
        description={
          <>
            <p
              role='status'
              aria-busy={head.refreshing}
              className={cn(STALE, 'min-h-[1.45em] max-sm:min-h-[2.9em]')}
            >
              {head.total === 0 ? null : head.sentence}
            </p>
            <BoardSegments
              label='보기'
              value={chart}
              options={CHARTS}
              onPick={showChart}
              tone='sheet'
              className='max-sm:mt-2 sm:absolute sm:top-4 sm:right-17'
            />
          </>
        }
      >
        {chart === 'spread' ? (
          <SheetBody state={spread} empty={head.total === 0} onReset={reset}>
            {(market) => (
              <SpreadChart
                market={market}
                floorRate={Number(condition.floorRate)}
                reference={reference}
              />
            )}
          </SheetBody>
        ) : (
          <SheetBody state={months} empty={head.total === 0} onReset={reset}>
            {(found) => (
              <MonthStage
                months={found}
                active={month.active}
                chart={chart}
                onHover={month.hover}
                onPick={month.pick}
              />
            )}
          </SheetBody>
        )}
      </TileSheet>
    </TileFull>
  );
}

/** 고른 하한율이 견줄 값의 하한율과 다르면 두 값의 기준이 달라 견주지 않는다. */
function useSameReference(floorRate: string): Reference | null {
  const reference = useReference(useAuctionScope().notice.floorRate);
  return reference !== null && Number(reference.floorRate) === Number(floorRate) ? reference : null;
}

interface SheetHead {
  readonly total: number | null;
  readonly sentence: string | null;
  readonly refreshing: boolean;
}
const NO_HEAD: SheetHead = { total: null, sentence: null, refreshing: false };

function spreadHead(state: ReadState<MarketShape>, reference: Reference | null): SheetHead {
  if (state.kind !== 'ready') return NO_HEAD;
  return {
    total: state.value.total,
    sentence: spreadSentence(state.value, reference),
    refreshing: state.refreshing
  };
}

function monthHead(state: ReadState<readonly MarketMonth[]>, active: number): SheetHead {
  if (state.kind !== 'ready') return NO_HEAD;
  const month = state.value[active];
  return {
    total: state.value.reduce((sum, { count }) => sum + count, 0),
    sentence: month === undefined ? null : monthSentence(month),
    refreshing: state.refreshing
  };
}

function SheetBody<Value>({
  state,
  empty,
  onReset,
  children
}: {
  readonly state: ReadState<Value>;
  readonly empty: boolean;
  /** 이 공고의 조건 그대로면 되돌릴 것이 없어 null이다. */
  readonly onReset: (() => void) | null;
  readonly children: (value: Value) => ReactNode;
}) {
  switch (state.kind) {
    case 'pending':
      return <Skeleton className='min-h-60 w-full flex-1' />;
    case 'failed':
      return <ReadFailure subject='지역 낙찰률' onRetry={state.retry} />;
    case 'ready':
      return (
        <div aria-busy={state.refreshing} className={cn(STALE, 'flex min-h-0 flex-1 flex-col')}>
          {empty ? (
            <div className='grid flex-1 place-content-center justify-items-center gap-2 text-control text-ink-3'>
              <p>이 조건에 맞는 공고가 없어요</p>
              {onReset === null ? null : (
                <Button variant='neutral' size='md' onClick={onReset}>
                  초기화
                </Button>
              )}
            </div>
          ) : (
            children(state.value)
          )}
        </div>
      );
  }
}
