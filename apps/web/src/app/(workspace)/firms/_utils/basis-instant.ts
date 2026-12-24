/**
 * @module 책임: 업체 찾기와 업체 상세가 숫자 옆에 적는 기준 시각을 정한다(#1359). 숫자는 매일 만드는 업체 회차 build와 그 뒤에 수집한 결과를 합친 것이라
 * 둘 중 늦은 시각이 기준이다.
 */
import { Temporal } from '@eatbid/domain';

export function basisInstant(meta: {
  readonly lineage: { readonly computedAt: string | null };
  readonly collected?: { readonly resultsThrough: string | null } | null | undefined;
}): Temporal.Instant | null {
  const known = [meta.lineage.computedAt, meta.collected?.resultsThrough ?? null].flatMap((at) =>
    at === null ? [] : [Temporal.Instant.from(at)]
  );
  return known.toSorted(Temporal.Instant.compare).at(-1) ?? null;
}
