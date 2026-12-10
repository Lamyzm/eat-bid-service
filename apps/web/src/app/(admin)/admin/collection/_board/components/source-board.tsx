/**
 * @module 책임: 수집 모드마다 한 줄로 마지막 생산·그 뒤 빈 발행·마지막 실행·마지막 발행 건수·최근 실패·끝 기록 없는 실행을 그린다(#576).
 *
 * 어느 칸도 색을 칠하지 않는다. 경과는 숫자로, 기준 값은 바로 아래 줄에 둔다 — 넘었는지는 감시 평가기가 위반으로 말한다(ADR 0092 결정 5).
 */
import Link from 'next/link';

import type { CollectionSourceSummary } from '@/api/operator';
import { buildCollectionSourceRoute } from '@/routing/admin';
import { formatCount } from '@/shared/lib/number-format';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { ToneTag } from '@/shared/ui/tone-tag';

import {
  agoText,
  elapsedAgainstBasis,
  intervalText,
  judgeWindowChip,
  medianText,
  tickResultText,
  unfinishedStatusText
} from '@/app/(admin)/admin/collection/_utils/present-collection';

/** 직전 발행 표본의 계약 최대(14)면 수를 적지 않는다. 그보다 적을 때만 몇 회의 중앙값인지 적는다. */
const FULL_MEDIAN_SAMPLE = 14;

const HEAD = 'px-2.5 text-label font-medium text-ink-3 whitespace-normal break-keep';
const CELL = 'px-2.5 py-2 align-top';

function Line({ children }: { readonly children: React.ReactNode }) {
  return (
    <span className='flex items-center gap-1.5 text-body text-ink-1 tabular-nums'>{children}</span>
  );
}

function Note({ children }: { readonly children: React.ReactNode }) {
  return <span className='block text-label text-ink-3 tabular-nums'>{children}</span>;
}

function ProductiveCell({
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

function LastTickCell({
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
        {tick.outcome === 'published' ? formatCount(tick.publishedCount) : null}
      </Line>
      <Note>시작 {agoText(tick.startedAt, observedAt)}</Note>
    </>
  );
}

function PublishedCell({ source }: { readonly source: CollectionSourceSummary }) {
  const tick = source.lastPublishedTick;
  if (tick === null) return <Line>발행 없음</Line>;
  const median = source.previousPublishedMedian;
  return (
    <>
      <Line>
        {formatCount(tick.publishedCount)}
        {tick.excludedCount > 0 ? (
          <span className='text-label text-ink-3'>제외 {formatCount(tick.excludedCount)}</span>
        ) : null}
      </Line>
      <Note>
        {median === null
          ? '직전 발행 없음'
          : source.previousPublishedSampleSize < FULL_MEDIAN_SAMPLE
            ? `직전 ${source.previousPublishedSampleSize}회 중앙값 ${medianText(median)}`
            : `직전 중앙값 ${medianText(median)}`}
      </Note>
    </>
  );
}

function FailureCell({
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

function UnfinishedCell({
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

export function SourceBoard({
  sources,
  observedAt
}: {
  readonly sources: readonly CollectionSourceSummary[];
  readonly observedAt: string;
}) {
  return (
    <Table aria-labelledby='collection-sources-title'>
      <TableHeader>
        <TableRow className='border-line'>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            모드
          </TableHead>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            마지막 생산
          </TableHead>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            그 뒤 0건 발행
          </TableHead>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            마지막 실행
          </TableHead>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            마지막 발행 건수
          </TableHead>
          <TableHead scope='col' rowSpan={2} className={HEAD}>
            최근 7일 실패
          </TableHead>
          <TableHead
            scope='colgroup'
            colSpan={2}
            className={`${HEAD} border-l border-line text-center`}
          >
            종료 기록 없음
          </TableHead>
        </TableRow>
        <TableRow className='border-line'>
          <TableHead scope='col' className={`${HEAD} border-l border-line`}>
            예약 실행
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            이름 없는 실행
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sources.map((source) => {
          const minRunsShown =
            source.expectation.productiveStaleAfterMinutes !== null &&
            source.expectation.productiveStaleMinRuns > 0;
          return (
            <TableRow key={source.collectionSourceId} className='border-line'>
              <TableCell className={CELL}>
                <Link
                  href={buildCollectionSourceRoute(source.collectionSourceId)}
                  className='text-body font-bold text-brand-strong hover:underline'
                >
                  {source.mode}
                </Link>
                <Note>{intervalText(source.expectation.expectedIntervalMinutes)}</Note>
              </TableCell>
              <TableCell className={CELL}>
                <ProductiveCell source={source} observedAt={observedAt} />
              </TableCell>
              <TableCell className={CELL}>
                <Line>run {formatCount(source.emptyPublishedRunsSinceProductive, '개')}</Line>
                {minRunsShown ? (
                  <Note>
                    기준 run {formatCount(source.expectation.productiveStaleMinRuns, '개')}
                  </Note>
                ) : null}
              </TableCell>
              <TableCell className={CELL}>
                <LastTickCell source={source} observedAt={observedAt} />
              </TableCell>
              <TableCell className={CELL}>
                <PublishedCell source={source} />
              </TableCell>
              <TableCell className={CELL}>
                <FailureCell source={source} observedAt={observedAt} />
              </TableCell>
              <TableCell className={`${CELL} border-l border-line`}>
                <UnfinishedCell source={source} observedAt={observedAt} />
              </TableCell>
              <TableCell className={CELL}>
                <Line>
                  {source.unnamedUnfinishedRunCount === 0
                    ? '없음'
                    : formatCount(source.unnamedUnfinishedRunCount, '개')}
                </Line>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
