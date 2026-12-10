/**
 * @module 책임: 수집 관제 조회를 다시 읽는 주기를 응답에서 고른다(#576). 어느 모드든 마지막 실행이 수집 중(`running`)이면 빠른 주기, 아니면 느린 주기다.
 *
 * 끝 기록 없는 실행 수(`unfinishedTickCount`)로도, 시작 전·발행 대기까지 고르지도 않는다 — 예약이 없는 모드(backfill 등)에서
 * 그렇게 죽은 채 남은 실행 하나가 보드를 몇 시간이고 빠른 주기에 묶는다. 수집 중인 채 죽은 실행도 같은 일을 만들지만, 그건 R7 심박
 * 기록이 run에 생겨야 가를 수 있다. 주기 값은 `time-policy`가 소유하고, 이 함수를 `queries.ts`의 queryOptions가 부른다.
 */
import type { CollectionSourceSummary } from '@eatbid/contracts/api/v1/operator';

import { collectionPoll } from '@/shared/lib/time-policy';

export function pollIntervalOf(summaries: readonly CollectionSourceSummary[]): number {
  return summaries.some(
    (summary) =>
      summary.lastTick?.outcome === 'unfinished' && summary.lastTick.runStatus === 'running'
  )
    ? collectionPoll.running
    : collectionPoll.idle;
}
