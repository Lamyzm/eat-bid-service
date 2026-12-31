/**
 * @module 책임: 펼친 `eatbid 값이었다면 낙찰` 칸 — 왼쪽 두 낙찰 수와 달마다 막대, 오른쪽 결과가 달라진 공고 — 를 잇는다. 달을 고르면 두 숫자와 오른쪽 목록, `자세히
 * 보기`가 그달을 따른다. 왼쪽은 홈이 이미 센 숫자라 펼치는 순간 서고 오른쪽만 새로 읽는다.
 */
'use client';

import Link from 'next/link';
import { useState } from 'react';

import { monthPairs } from '@/entities/value-method/utils/month-pairs';
import { buildResultsRoute } from '@/routing/results';
import { cn } from '@/shared/lib/cn';
import { formatCount, formatEokWon } from '@/shared/lib/number-format';
import { buttonVariants } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { FlowText } from '@/shared/ui/flow-number';
import { Icons } from '@/shared/ui/icons';
import { Skeleton } from '@/shared/ui/skeleton';

import { Refreshing } from '@/app/(workspace)/home/_components/refreshing';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import { useCompareGroup } from '../hooks/use-compare-group';
import { useComparedAuctions } from '../hooks/use-compared-auctions';
import { usePickedMonth } from '../hooks/use-picked-month';
import { compareGroups } from '../utils/compare-groups';
import { periodText, type ReplayFigures, type ReplayWins } from '../utils/present-missed';
import { AuctionsSheet } from './auctions-sheet';
import { CompareTabs } from './compare-tabs';
import { PairBars } from './pair-bars';
import { WinFacts } from './win-facts';

export default function MissedFull({
  wins,
  winsRefreshing
}: {
  readonly wins: ReplayWins;
  /** 홈의 숫자가 아직 앞 사업장의 것이다. */
  readonly winsRefreshing: boolean;
}) {
  const { picked, pickMonth } = usePickedMonth(wins.months);
  const [pointed, setPointed] = useState<string | null>(null);
  const shown = wins.months.find(({ month }) => month === pointed) ?? picked;
  const figures = shown?.figures ?? wins.figures;
  // 마우스를 한 달에 둔 채 자판으로 다른 달을 고르면 고른 달을 보인다.
  const pick = (month: string | null) => {
    setPointed(null);
    pickMonth(month);
  };
  return (
    <TileFull>
      <Refreshing active={winsRefreshing}>
        <TileSide description={<FlowText>{periodText(shown?.month ?? null, figures)}</FlowText>}>
          <WinFacts figures={figures} widest={wins.figures} />
          <MissedAmount figures={figures} />
          <PairBars
            pairs={monthPairs(wins.months)}
            picked={picked?.month ?? null}
            pointed={pointed}
            onPoint={setPointed}
            onPick={pick}
          />
          <DetailLink month={picked?.month ?? null} />
        </TileSide>
      </Refreshing>
      <ComparedSheet
        wins={wins}
        month={picked?.month ?? null}
        figures={picked?.figures ?? wins.figures}
      />
    </TileFull>
  );
}

function MissedAmount({ figures }: { readonly figures: ReplayFigures }) {
  return (
    <p data-slot='missed-amount'>
      <span>
        <FlowText>{`eatbid 값만 낙찰한 ${formatCount(figures.replayWonMissed)}`}</FlowText>
        {/* 휴대폰에서는 바로 옆의 금액이 말하므로 한 줄에 들게 줄인다. */}
        <span className='max-sm:sr-only'>의 낙찰 금액</span>
      </span>
      <b>
        <FlowText>{formatEokWon(figures.replayAmountMissed.amount)}</FlowText>
      </b>
    </p>
  );
}

function ComparedSheet({
  wins,
  month,
  figures
}: {
  readonly wins: ReplayWins;
  readonly month: string | null;
  readonly figures: ReplayFigures;
}) {
  const { group } = useCompareGroup();
  const { picked: businessIds } = usePickedBusinesses();
  const listed = useComparedAuctions(wins, group, month);
  const tabs = <CompareTabs wins={wins} month={month} figures={figures} />;
  switch (listed.kind) {
    case 'pending':
      return (
        <TileSheet lead={tabs} title={<Skeleton className='h-7 w-40' />}>
          <Skeleton className='h-80 w-full' />
        </TileSheet>
      );
    case 'failed':
      return (
        <TileSheet lead={tabs} title='공고'>
          <ReadFailure subject='공고' onRetry={listed.retry} />
        </TileSheet>
      );
    case 'ready': {
      const picked = compareGroups(figures).find(({ key }) => key === group);
      return (
        <Refreshing active={listed.refreshing}>
          <AuctionsSheet
            tabs={tabs}
            groupName={picked?.name ?? ''}
            listed={listed.value}
            listKey={[group, month ?? 'year', ...businessIds].join('|')}
            rest={Math.max(0, (picked?.count ?? 0) - listed.value.auctions.length)}
          />
        </Refreshing>
      );
    }
  }
}

/** 결과의 `eatbid 값이었다면 낙찰` 칸을 고른 사업장과 달 그대로 펼쳐 여는 단추다. */
function DetailLink({ month }: { readonly month: string | null }) {
  const { picked } = usePickedBusinesses();
  return (
    <Link
      href={buildResultsRoute({ businessIds: picked, month, open: 'model' })}
      className={cn(
        buttonVariants({ size: 'sm' }),
        'h-10 flex-none gap-0.5 self-end bg-tile-ink pr-3 text-control text-tile-ground hover:bg-tile-ink/90 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tile-ink focus-visible:outline-solid max-lg:h-11'
      )}
    >
      <span className='sr-only'>결과 화면에서 </span>자세히 보기
      <Icons.chevronRight aria-hidden />
    </Link>
  );
}
