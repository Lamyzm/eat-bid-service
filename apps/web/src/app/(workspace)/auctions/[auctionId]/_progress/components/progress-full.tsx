/** @module 책임: 명단이 나오기 전이나 유찰된 공고의 펼친 첫 칸을 잇는다. 왼쪽은 시간과 단계, 오른쪽은 사업장마다의 값과 이 학교 지난 낙찰값이다. */
'use client';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';
import Link from 'next/link';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import {
  modelNameOf,
  NATIONAL_MODEL
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { itemNameOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { modelLook } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { useExtensionMissing } from '../hooks/use-extension-missing';
import { useProgress } from '../hooks/use-progress';
import type { CrowdGuess } from '../utils/crowd';
import { valueSheet, type OwnValue } from '../utils/own-values';
import { CompareBoard, type EatbidMark } from './compare-board';
import { OwnValuesTable } from './own-values-table';
import { ProgressNumber } from './progress-number';
import { ProgressSteps } from './progress-steps';
import './progress-full.css';

export default function ProgressFull({
  outcome
}: {
  readonly outcome: MyAuctionOutcomeV1Response;
}) {
  const { notice } = useAuctionScope();
  const { progress, values, standing, registered, rounds, crowd, bidderCount } =
    useProgress(outcome);
  const { main, steps, failed } = progress;
  const { entered, locked } = valueSheet(values);
  const wins =
    rounds.kind === 'ready'
      ? rounds.value.flatMap((round) =>
          // 하한율이 다른 공고의 낙찰값은 이 공고의 값과 견줄 수 없다.
          round.win !== null && round.floorRate === notice.floorRate ? [round.win.rate] : []
        )
      : [];
  const extensionMissing = useExtensionMissing(!failed && entered === 0 && values.length > 0);
  return (
    <TileFull>
      <TileSide>
        <ProgressNumber main={main} />
        {crowd === null ? null : <Crowd crowd={crowd} item={itemNameOf(notice.items)} />}
        {bidderCount === null || bidderCount === 0 ? null : (
          <dl className='text-label'>
            <Stat name='참여 업체 수' value={formatCount(bidderCount, '곳')} />
          </dl>
        )}
        <div className='flex min-h-0 flex-1 flex-col justify-end'>
          <div className='flex max-h-57 min-h-25.5 flex-1 flex-col'>
            <ProgressSteps steps={steps} failed={failed} linked />
          </div>
        </div>
        {failed ? null : (
          <p className='text-label text-tile-sub'>명단은 낙찰이 정해진 뒤에 나와요.</p>
        )}
      </TileSide>
      <TileSheet
        title={entered > 0 ? `내가 넣은 값 ${formatCount(entered, '곳')}` : sheetTitle(values)}
        description={
          values.length === 0
            ? winsText(wins)
            : failed
              ? undefined
              : extensionMissing
                ? '내가 넣은 값은 크롬 확장을 연결하면 나와요'
                : '명단이 나오면 등수도 나와요'
        }
      >
        <div className='flex min-h-full flex-col'>
          {registered.kind === 'failed' ? (
            <ReadFailure subject='사업장' onRetry={registered.retry} />
          ) : null}
          {values.length === 0 ? null : <OwnValuesTable rows={values} />}
          {rounds.kind === 'ready' ? (
            <Compare wins={wins} values={values} standingId={standing?.businessId ?? null} />
          ) : rounds.kind === 'failed' ? (
            <ReadFailure subject='지난 낙찰값' onRetry={rounds.retry} />
          ) : (
            <Skeleton className='mt-6 h-44 w-full' />
          )}
          {locked && !failed ? <PassNote /> : null}
        </div>
      </TileSheet>
    </TileFull>
  );
}

function winsText(wins: readonly unknown[]): string | undefined {
  return wins.length === 0 ? undefined : `낙찰값 ${formatCount(wins.length)}`;
}

function sheetTitle(values: readonly OwnValue[]): string {
  if (values.length === 0) return '이 학교 지난 낙찰';
  return valueSheet(values).showEatbid ? '사업장별 eatbid 값' : '내가 넣은 값';
}

function Stat({ name, value }: { readonly name: string; readonly value: string }) {
  return (
    <div>
      <dt className='text-tile-sub'>{name}</dt>
      <dd className='text-section font-bold tabular-nums'>{value}</dd>
    </div>
  );
}

function Crowd({ crowd, item }: { readonly crowd: CrowdGuess; readonly item: string | null }) {
  const { middle, least, most, notices } = crowd;
  return (
    <dl className='flex flex-wrap gap-x-6 gap-y-1 text-label'>
      <Stat name='예상 참여 업체 수' value={formatCount(middle, '곳')} />
      <Stat
        name={`이 학교 ${item === null ? '' : `${item} `}지난 ${formatCount(notices)}`}
        value={
          least === most
            ? formatCount(most, '곳')
            : `${groupDigits(least)}~${formatCount(most, '곳')}`
        }
      />
    </dl>
  );
}

function Compare({
  wins,
  values,
  standingId
}: {
  readonly wins: Parameters<typeof CompareBoard>[0]['wins'];
  readonly values: readonly OwnValue[];
  readonly standingId: string | null;
}) {
  const standing = values.find(({ businessId }) => businessId === standingId);
  if (wins.length === 0)
    return (
      <p className='pt-6 text-center text-control text-ink-3'>
        이 학교에는 아직 비교할 지난 낙찰이 없어요
      </p>
    );
  return (
    <CompareBoard
      wins={wins}
      marks={values.flatMap(({ businessId, name, bid }) =>
        bid === null ? [] : [{ key: businessId, name, rate: bid.rate }]
      )}
      eatbid={eatbidMark(standing)}
      standingId={standing?.bid === null ? null : standingId}
    />
  );
}

/** 여러 사업장의 값을 다 찍으면 어느 사업장의 값인지 읽을 수 없어 기준 사업장의 값만 찍는다. */
function eatbidMark(standing: OwnValue | undefined): EatbidMark | null {
  if (standing === undefined || standing.eatbid.kind !== 'value') return null;
  const { modelId, value } = standing.eatbid;
  return {
    name:
      modelId === null
        ? 'eatbid 값'
        : modelId === NATIONAL_MODEL
          ? modelNameOf(modelId)
          : `eatbid ${modelNameOf(modelId)}`,
    rate: value.rate,
    look: modelLook(modelId ?? 'k2')
  };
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
