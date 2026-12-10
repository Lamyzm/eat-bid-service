/**
 * @module 책임: 수집 관제 화면이 다시 읽는 주기를 정한다(#576). 어느 모드든 마지막 실행이 수집 중(`running`)이면 2.5초, 아니면 30초다.
 *
 * 끝 기록 없는 실행 수(`unfinishedTickCount`)로도, 시작 전·발행 대기까지 고르지도 않는다 — 예약이 없는 모드(backfill 등)에서
 * 그렇게 죽은 채 남은 실행 하나가 보드를 몇 시간이고 2.5초에 묶는다. 수집 중인 채 죽은 실행도 같은 일을 만들지만, 그건 R7 심박
 * 기록이 run에 생겨야 가를 수 있다.
 */
import type { CollectionSourceSummary } from '@/api/operator';

export const RUNNING_POLL_MS = 2_500;
export const IDLE_POLL_MS = 30_000;

export function pollIntervalOf(summaries: readonly CollectionSourceSummary[]): number {
  return summaries.some(
    (summary) =>
      summary.lastTick?.outcome === 'unfinished' && summary.lastTick.runStatus === 'running'
  )
    ? RUNNING_POLL_MS
    : IDLE_POLL_MS;
}
