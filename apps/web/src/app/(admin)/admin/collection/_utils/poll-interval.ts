/**
 * @module 책임: 수집 관제 화면이 다시 읽는 주기를 정한다(#576). 마지막 실행이 끝나지 않았으면 2.5초, 아니면 30초다.
 *
 * 끝 기록 없는 실행 수(`unfinishedTickCount`)로 고르지 않는다 — 죽은 채 남은 옛 회차 하나가 화면을 늘 2.5초에 묶는다. 마지막 실행이
 * 죽은 채 남아도 같은 일이 생기지만, 그때는 다음 예약 실행이 마지막 실행을 바꾼다.
 */
import type { CollectionSourceSummary } from '@/api/operator';

export const RUNNING_POLL_MS = 2_500;
export const IDLE_POLL_MS = 30_000;

export function pollIntervalOf(summaries: readonly CollectionSourceSummary[]): number {
  return summaries.some((summary) => summary.lastTick?.outcome === 'unfinished')
    ? RUNNING_POLL_MS
    : IDLE_POLL_MS;
}
