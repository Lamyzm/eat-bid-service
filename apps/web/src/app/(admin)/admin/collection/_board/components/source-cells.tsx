/**
 * @module 책임: 수집 모드 표 한 줄의 칸들 — 모드, 마지막 1건 이상 발행, 그 뒤 0건 발행, 마지막 실행, 마지막 발행 건수, 최근 7일 실패, 종료
 * 기록 없는 실행 — 을 그린다(#576). 칸 글은 `present-collection.ts`가 만들고 여기서는 글을 놓기만 한다.
 *
 * 어느 칸도 색을 칠하지 않는다. 경과는 숫자로, 기준 값은 바로 아래 줄에 둔다 — 넘었는지는 감시 평가기가 위반으로 말한다(ADR 0092 결정 5).
 */
import Link from 'next/link';

import type { CollectionSourceSummary } from '@/api/operator';
import { buildCollectionSourceRoute } from '@/routing/admin';
import { formatCount } from '@/shared/lib/number-format';
import { ToneTag } from '@/shared/ui/tone-tag';

import {
  agoText,
  elapsedAgainstBasis,
  intervalText,
  judgeWindowChip,
  previousMedianText,
  tickResultText,
  unfinishedStatusText
} from '@/app/(admin)/admin/collection/_utils/present-collection';

function Line({ children }: { readonly children: React.ReactNode }) {
  return (
    <span className='flex items-center gap-1.5 text-body text-ink-1 tabular-nums'>{children}</span>
  );
}

function Note({ children }: { readonly children: React.ReactNode }) {
  return <span className='block text-label text-ink-3 tabular-nums'>{children}</span>;
}

export function ProductiveCell({
  source,
  observedAt
}: {
  readonly source: CollectionSourceSummary;
  readonly observedAt: string;
}) {
  const shown = elapsedAgainstBasis(
    source.lastProductiveAt,
    source.expectation.productiveStaleAfterMinutes,
    observedAt
  );
  const chip = judgeWindowChip(source.inJudgeWindow);
  return (
    <>
      <Line>
        {shown.elapsed}
        {chip === null ? null : <ToneTag tone={chip.tone}>{chip.text}</ToneTag>}
      </Line>
      <Note>{shown.basis}</Note>
    </>
  );
}

export function LastTickCell({
  source,
  observedAt
}: {
  readonly source: CollectionSourceSummary;
  readonly observedAt: string;
}) {
  const tick = source.lastTick;
  if (tick === null) return <Line>실행 없음</Line>;
  return (
    <>
      <Line>
        <ToneTag tone='neutral'>{tickResultText(tick)}</ToneTag>
      </Line>
      <Note>시작 {agoText(tick.startedAt, observedAt)}</Note>
    </>
  );
}

export function PublishedCell({ source }: { readonly source: CollectionSourceSummary }) {
  const tick = source.lastPublishedTick;
  if (tick === null) return <Line>발행 없음</Line>;
  return (
    <>
      <Line>
        {formatCount(tick.publishedCount)}
        {tick.excludedCount > 0 ? (
          <span className='text-label text-ink-3'>제외 {formatCount(tick.excludedCount)}</span>
        ) : null}
      </Line>
      <Note>
        {previousMedianText(source.previousPublishedMedian, source.previousPublishedSampleSize)}
      </Note>
    </>
  );
}

export function FailureCell({
  source,
  observedAt
}: {
  readonly source: CollectionSourceSummary;
  readonly observedAt: string;
}) {
  const last = source.lastFailedTick;
  if (last === null && source.failedTicks7d === 0) return <Line>없음</Line>;
  return (
    <>
      <Line>
        {formatCount(source.failedTicks7d, '회')}
        {last === null ? null : (
          <span className='text-label text-ink-3'>{agoText(last.startedAt, observedAt)}</span>
        )}
      </Line>
      {last === null ? null : (
        <Note>
          <span className='block max-w-40 truncate' title={last.failureCategory}>
            {last.failureCategory}
          </span>
        </Note>
      )}
    </>
  );
}

export function UnfinishedCell({
  source,
  observedAt
}: {
  readonly source: CollectionSourceSummary;
  readonly observedAt: string;
}) {
  const oldest = source.oldestUnfinishedTick;
  if (source.unfinishedTickCount === 0) return <Line>없음</Line>;
  return (
    <>
      <Line>{formatCount(source.unfinishedTickCount, '개')}</Line>
      {oldest === null ? null : (
        <Note>
          {unfinishedStatusText(oldest.runStatus)}, {agoText(oldest.startedAt, observedAt)} 시작
        </Note>
      )}
    </>
  );
}

export function ModeCell({ source }: { readonly source: CollectionSourceSummary }) {
  return (
    <>
      <Link
        href={buildCollectionSourceRoute(source.collectionSourceId)}
        className='text-body font-bold text-brand-strong hover:underline'
      >
        {source.mode}
      </Link>
      <Note>{intervalText(source.expectation.expectedIntervalMinutes)}</Note>
    </>
  );
}

/** 기준 run 수는 신선도를 보는 모드이고 기준이 있을 때만 적는다. */
export function EmptyRunsCell({ source }: { readonly source: CollectionSourceSummary }) {
  const minRunsShown =
    source.expectation.productiveStaleAfterMinutes !== null &&
    source.expectation.productiveStaleMinRuns > 0;
  return (
    <>
      <Line>run {formatCount(source.emptyPublishedRunsSinceProductive, '개')}</Line>
      {minRunsShown ? (
        <Note>기준 run {formatCount(source.expectation.productiveStaleMinRuns, '개')}</Note>
      ) : null}
    </>
  );
}

export function UnnamedCell({ source }: { readonly source: CollectionSourceSummary }) {
  return (
    <Line>
      {source.unnamedUnfinishedRunCount === 0
        ? '없음'
        : formatCount(source.unnamedUnfinishedRunCount, '개')}
    </Line>
  );
}
