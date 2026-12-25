/**
 * @module 책임: 하루 본문과 내 값을 짝으로 묶고, 화면이 지금 그리고 있는 짝을 언제 바꿀지 정한다. 둘 가운데 하나만 새것인 그림을 그리지 않고, 새 짝이 올
 * 때까지 앞 그림을 둔다(PDR-0040 결정 7).
 */
import type { MyOpeningDayV1Response } from '@eatbid/contracts/api/v1/me';

import type { OpeningDayV1Response } from '@/api/opening-days';

export interface DayBody {
  readonly day: string;
  /** 이 시도로 좁혀 받은 본문이다. null이면 전국이다. */
  readonly readSido: string | null;
  /** 이 본문에서 보여 줄 시도다. 전국 본문을 받아도 화면은 한 시도만 보일 수 있다. */
  readonly sido: string | null;
  readonly opening: OpeningDayV1Response;
  readonly mine: MyOpeningDayV1Response;
}

export function isSameRead(
  body: DayBody,
  { day, readSido }: Pick<DayBody, 'day' | 'readSido'>
): boolean {
  return body.day === day && body.readSido === readSido;
}

/**
 * @param latest 고른 날의 짝이다. 아직 받는 중이면 null이다.
 * @param settled 받는 중인 것이 없다. 같은 날을 다시 읽을 때 둘이 따로 도착해도 그림은 한 번만 바뀐다.
 */
export function nextBody(
  shown: DayBody | null,
  latest: DayBody | null,
  settled: boolean
): DayBody | null {
  if (latest === null) return shown;
  if (shown === null || !isSameRead(shown, latest)) return latest;
  if (settled && (shown.opening !== latest.opening || shown.mine !== latest.mine)) return latest;
  return shown.sido === latest.sido ? shown : { ...shown, sido: latest.sido };
}

/** 그날 낙찰이 나온 공고 수다. 새 결과를 셀 때 목록의 수와 견준다. */
export function awardedIn(body: DayBody): number {
  return body.opening.bySido.reduce((sum, { counts }) => sum + counts.awarded, 0);
}

/** 보는 지역에서 명단이 아직 공개되지 않은 공고 수다. */
export function pendingIn({ opening, sido }: DayBody): number {
  return opening.bySido
    .filter(({ sidoCodeValueId }) => sido === null || sidoCodeValueId === sido)
    .reduce((sum, { counts }) => sum + counts.scheduled + counts.rosterPending, 0);
}
