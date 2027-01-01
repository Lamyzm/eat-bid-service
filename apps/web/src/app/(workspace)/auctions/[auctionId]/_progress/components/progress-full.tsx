/** @module 책임: 명단이 나오기 전이나 유찰된 공고의 펼친 첫 칸을 잇는다. 왼쪽은 시간과 단계, 고른 사업장의 값과 지난 낙찰 사이의 자리, 오른쪽은 사업장마다의 추천과 넣은 값이다. */
'use client';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';
import Link from 'next/link';

import { OfferValue } from '@/entities/own-value/components/offer-value';
import { PlacePlot } from '@/entities/value-place/components/place-plot';
import { placeRounds } from '@/entities/value-place/utils/place-plot';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { buttonVariants } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { isFew } from '@/app/(workspace)/auctions/[auctionId]/_utils/business-cells';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useExtensionMissing } from '../hooks/use-extension-missing';
import { useProgress } from '../hooks/use-progress';
import { pastNotices } from '../utils/past-notices';
import { placeMarks, valueSheet } from '../utils/value-sheet';
import { PastWins } from './past-wins';
import { ProgressSteps } from './progress-steps';
import { isLongTime, ProgressTime } from './progress-time';
import { ValueTable } from './value-table';
import './notice-value.css';

export default function ProgressFull({
  outcome
}: {
  readonly outcome: MyAuctionOutcomeV1Response;
}) {
  const { notice } = useAuctionScope();
  const { progress, strip, standing, registered, pick, rounds, crowd } = useProgress(outcome);
  const { main, steps, failed, biddable } = progress;
  const { rows, entered, offer } = strip;
  const count = rows.length;
  const standingId = standing?.businessId ?? null;
  const sheet = valueSheet(rows, biddable);
  const isUnlinked = useExtensionMissing(!failed && entered === 0 && count > 0);
  const facts = [
    crowd === null ? null : `예상 참여 업체 수 ${formatCount(crowd.middle, '곳')}`,
    entered === 0 ? null : `넣음 ${formatCount(entered, '곳')}`
  ].filter((fact) => fact !== null);
  return (
    <TileFull>
      <TileSide>
        <div data-slot='full-time'>
          <p data-slot='notice-number' data-long={isLongTime(main) || undefined}>
            <ProgressTime main={main} />
          </p>
          <ProgressSteps steps={steps} failed={failed} />
        </div>
        {offer === null || standing === null ? null : (
          <OfferValue name={standing.name} face={offer} hasBelow={entered > 0} />
        )}
        <PlacePlot
          rounds={
            rounds.kind === 'ready' ? placeRounds(pastNotices(rounds.value, notice.floorRate)) : []
          }
          marks={placeMarks(rows)}
          standingKey={standingId}
        />
      </TileSide>
      <TileSheet
        title={count === 0 ? '이 학교 지난 낙찰' : `사업장 ${formatCount(count, '곳')}`}
        description={facts.length === 0 ? undefined : facts.join(', ')}
      >
        <div data-slot='value-sheet'>
          {registered.kind === 'failed' ? (
            <ReadFailure subject='사업장' onRetry={registered.retry} />
          ) : null}
          {count === 0 ? null : <ValueTable sheet={sheet} standingId={standingId} onPick={pick} />}
          {sheet.isLocked && !failed ? <PassNote /> : null}
          {isUnlinked ? (
            <p className='px-3 pt-3 text-label text-ink-2'>
              내가 넣은 값은 크롬 확장을 연결하면 나와요
            </p>
          ) : null}
          {isFew(count) ? (
            <>
              {count === 0 ? null : (
                <h4 className='px-3 pt-4 pb-1 text-body font-bold text-ink-1'>이 학교 지난 낙찰</h4>
              )}
              {rounds.kind === 'ready' ? (
                <PastWins rounds={rounds.value} firms={count} />
              ) : rounds.kind === 'failed' ? (
                <ReadFailure subject='지난 낙찰값' onRetry={rounds.retry} />
              ) : (
                <Skeleton className='mt-3 h-44 w-full' />
              )}
            </>
          ) : null}
        </div>
      </TileSheet>
    </TileFull>
  );
}

function PassNote() {
  return (
    <div className='mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control bg-press px-4 py-3 text-label'>
      <p>이용권이 있으면 개찰 전 공고에 eatbid 값이 나와요.</p>
      <Link href='/account' className={cn(buttonVariants({ variant: 'neutral', size: 'md' }))}>
        내 계정
      </Link>
    </div>
  );
}
