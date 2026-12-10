/** @module 책임: 수집 모드 상세 위에 보드 한 줄과 같은 값(마지막 생산·빈 발행·회차·건수·실패·끝 기록 없음·지금)과 기준을 라벨+값 칸으로 그린다(#576). */
import type { CollectionSourceSummary, CollectionTick } from '@/api/operator';
import { formatCount } from '@/shared/lib/number-format';

import { FactBand, FactCell } from '@/app/(admin)/admin/collection/_components/fact-cell';
import {
  agoText,
  basisText,
  elapsedAgainstBasis,
  intervalText,
  judgeNowText,
  judgeWindowText,
  medianText,
  momentText,
  tickResultText,
  unfinishedStatusText,
  emptyTicksSinceProductive
} from '@/app/(admin)/admin/collection/_utils/present-collection';

export function SourceFacts({
  summary,
  ticks,
  observedAt
}: {
  readonly summary: CollectionSourceSummary;
  readonly ticks: readonly CollectionTick[];
  readonly observedAt: string;
}) {
  const productive = elapsedAgainstBasis(
    summary.lastProductiveAt,
    summary.expectation.productiveStaleAfterMinutes,
    observedAt
  );
  const emptyTicks = emptyTicksSinceProductive(ticks, summary.lastProductiveAt);
  const last = summary.lastTick;
  const published = summary.lastPublishedTick;
  const failed = summary.lastFailedTick;
  return (
    <div className='grid gap-3'>
      <FactBand label='지금 상태'>
        <FactCell label='마지막 1건 이상 발행' value={productive.elapsed} note={productive.basis} />
        <FactCell
          label='그 뒤 0건 발행'
          value={`run ${formatCount(summary.emptyPublishedRunsSinceProductive, '개')}`}
          note={emptyTicks === null ? undefined : `실행 ${formatCount(emptyTicks, '번')}`}
        />
        <FactCell
          label='마지막 실행'
          value={last === null ? '실행 없음' : tickResultText(last)}
          note={last === null ? undefined : `시작 ${agoText(last.startedAt, observedAt)}`}
        />
        <FactCell
          label='마지막 발행 건수'
          value={published === null ? '발행 없음' : formatCount(published.publishedCount)}
          note={
            summary.previousPublishedMedian === null
              ? '직전 발행 없음'
              : `직전 중앙값 ${medianText(summary.previousPublishedMedian)}`
          }
        />
      </FactBand>
      <FactBand label='실패와 종료 기록 없는 실행'>
        <FactCell
          label='최근 7일 실패'
          value={formatCount(summary.failedTicks7d, '회')}
          note={
            failed === null
              ? undefined
              : `${agoText(failed.startedAt, observedAt)} ${failed.failureCategory}`
          }
        />
        <FactCell
          label='종료 기록 없는 예약 실행'
          value={
            summary.unfinishedTickCount === 0
              ? '없음'
              : formatCount(summary.unfinishedTickCount, '개')
          }
          note={
            summary.oldestUnfinishedTick === null
              ? undefined
              : `가장 오래된 것 ${momentText(summary.oldestUnfinishedTick.startedAt)} 시작, ${unfinishedStatusText(summary.oldestUnfinishedTick.runStatus)}`
          }
        />
        <FactCell
          label='이름 없는 실행'
          value={
            summary.unnamedUnfinishedRunCount === 0
              ? '없음'
              : formatCount(summary.unnamedUnfinishedRunCount, '개')
          }
        />
        <FactCell label='지금' value={judgeNowText(summary.inJudgeWindow)} />
      </FactBand>
      <FactBand label='기준'>
        <FactCell label='주기' value={intervalText(summary.expectation.expectedIntervalMinutes)} />
        <FactCell
          label='신선도 기준'
          value={basisText(summary.expectation.productiveStaleAfterMinutes)}
        />
        <FactCell label='감시 시간대' value={judgeWindowText(summary.expectation)} />
        <FactCell label='최소 건수' value={formatCount(summary.expectation.minItems)} />
        <FactCell
          label='0건 발행 기준'
          value={`run ${formatCount(summary.expectation.productiveStaleMinRuns, '개')}`}
        />
        <FactCell label='규칙 버전' value={summary.expectation.ruleVersion} />
      </FactBand>
      <p className='max-w-read text-label break-keep text-pretty text-ink-3'>
        근거 {summary.expectation.evidence}
      </p>
    </div>
  );
}
