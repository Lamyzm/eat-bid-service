/**
 * @module 책임: 처음에 빼 두는 까닭 가운데 켜고 끌 수 있는 것과, 까닭마다 켜고 끌 때 달라지는 업체 수를 정한다(#1676·#1696).
 */
import type { OperatorFirmListV1Response, OperatorFirmSetAsideReason } from '@/api/operator';
import { SET_ASIDE_REASONS } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';

import type { FirmRow } from './firm-rows';

export type SetAsideCounts = ReadonlyMap<OperatorFirmSetAsideReason, number>;

/** 추천이 나오는 공고를 센 결과를 받았는지다. 세기 전의 결과는 null이고, 배포가 겹치는 동안의 옛 서버는 key를 싣지 않는다. */
export function countsRecommendable({ firms }: Pick<OperatorFirmListV1Response, 'firms'>): boolean {
  return firms.some(({ recommendableBids }) => (recommendableBids ?? null) !== null);
}

/** 기준을 정하지 않은 까닭은 어느 업체에도 붙지 않아 켜고 끌 것이 없다. 추천이 나오는 공고는 세기 전에도 그렇다. */
export function reasonsOf(
  response: Pick<OperatorFirmListV1Response, 'rule' | 'firms'>
): readonly OperatorFirmSetAsideReason[] {
  const { rule } = response;
  if (rule === null) return SET_ASIDE_REASONS.slice(0, 2);
  const limitsRecommendable =
    (rule.recommendableShareBelow ?? null) !== null && countsRecommendable(response);
  return SET_ASIDE_REASONS.filter((reason) => {
    if (reason === 'excluded-area') return rule.excludedAreaCodeValueIds.length > 0;
    return reason !== 'few-recommendable' || limitsRecommendable;
  });
}

/** 빼 두는 까닭이 없거나, 있는 까닭을 모두 다시 보이게 했는지다. */
export function kept(row: FirmRow, shown: readonly OperatorFirmSetAsideReason[]): boolean {
  return row.firm.setAside.every((reason) => shown.includes(reason));
}

/**
 * 까닭 하나만 켜거나 끄면 목록에서 빠지거나 나오는 업체 수다. 다른 까닭으로도 빠진 업체는 그 까닭을 꺼도 나오지 않으므로 세지 않는다. 그래야 켜고 끈 뒤의
 * 업체 수와 맞는다.
 */
export function setAsideCounts(
  rows: readonly FirmRow[],
  shown: readonly OperatorFirmSetAsideReason[]
): SetAsideCounts {
  const counts = new Map<OperatorFirmSetAsideReason, number>();
  for (const { firm } of rows) {
    const hiding = firm.setAside.filter((reason) => !shown.includes(reason));
    if (hiding.length > 1) continue;
    for (const reason of hiding.length === 0 ? firm.setAside : hiding) {
      counts.set(reason, (counts.get(reason) ?? 0) + 1);
    }
  }
  return counts;
}
