/**
 * @module 책임: 명단이 나온 공고의 회차 창이 이번 달까지 닿는지와, 회차의 날짜에 해를 붙일지 견줄 시각을 정한다. 창을 옮기는 규칙은 서버의
 * `listOrganizationRounds`가 갖고, 여기서는 그 끝만 같은 셈으로 읽는다.
 */
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

import type { Round } from './round';

/** 24달 창은 이 공고가 개찰한 달 뒤로 11달까지다. */
const MONTHS_AFTER = 11;

function monthIndex(instant: string): number {
  const [year, month] = kstDateTextOf(instantMilliseconds(instant)).split('-').map(Number);
  return (year ?? 0) * 12 + (month ?? 0);
}

/** 오래된 공고의 창은 지난달이나 그 전에 끝난다. 이때는 `최근`이라고 부르지 않는다. */
export function reachesNow(openedAt: string | null, asOf: string): boolean {
  return openedAt === null || monthIndex(asOf) <= monthIndex(openedAt) + MONTHS_AFTER;
}

/** 해를 붙일지 견줄 시각이다. 오늘까지 이어진 창은 가장 최근 회차다 — 해가 바뀐 직후에 모든 날짜에 지난해가 붙지 않는다. 오래된 창은 오늘과 견준다. */
export function yearBasis(
  rounds: readonly Round[],
  openedAt: string | null,
  asOf: string
): string | undefined {
  return reachesNow(openedAt, asOf) ? rounds.at(-1)?.openedAt : asOf;
}
