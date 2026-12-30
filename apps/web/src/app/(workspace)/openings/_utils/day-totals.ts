/**
 * @module 책임: 지금 고른 날의 시도별 공고 수를 정한다. 본문을 받았으면 본문의 수를, 아직이면 개찰일 목록의 수를 써서 지역 단추가 고르는 즉시 바뀌고, 다 받은
 * 뒤에는 그림의 공고 수와 맞는다.
 */
import type { DayCounts } from './area-rules';
import type { DayBody } from './day-body';

export function dayTotals(
  day: string,
  listed: readonly DayCounts[],
  body: DayBody | null
): DayCounts {
  if (body !== null && body.day === day) return bodyTotals(body);
  return listed.find((entry) => entry.day === day) ?? { day, total: 0, bySido: [] };
}

/** 본문은 한 시도만 받아도 시도별 수에는 그날 전체를 적는다. */
export function bodyTotals({ day, opening }: DayBody): DayCounts {
  const bySido = opening.bySido.map(({ sidoCodeValueId, counts }) => ({
    sidoCodeValueId,
    count: Object.values(counts).reduce((sum, count) => sum + count, 0)
  }));
  return { day, total: bySido.reduce((sum, { count }) => sum + count, 0), bySido };
}
