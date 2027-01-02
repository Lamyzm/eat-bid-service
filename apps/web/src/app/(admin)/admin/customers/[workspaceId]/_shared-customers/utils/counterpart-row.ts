/**
 * @module 책임: 고른 사업장 판의 함께 넣은 고객 한 줄을 만든다 — 이 사업장이 넣은 공고 가운데 함께 넣은 비율(막대)과 건수, 상대 상태와 상대 쪽
 * 비율(admin-ia README §5.2, #707).
 */
import type { OperatorSharedCounterpart } from '@/api/operator';
import {
  STANDING_TEXT,
  anyByArea,
  counterpartName,
  percentText,
  shareCount
} from '@/app/(admin)/admin/_shared-customers/utils/present-shared';
import { formatCount } from '@/shared/lib/number-format';
import { shortFirmName } from '@/shared/lib/short-firm-name';

export interface CounterpartRow {
  readonly workspaceId: string;
  readonly name: string;
  /** 좁은 칸에 보일 이름이다. 상호는 `주식회사` 같은 앞말이 같아 잘리면 어느 곳인지 가릴 수 없다. */
  readonly shortName: string;
  /** 막대 길이다. 0에서 1 사이다. */
  readonly ownRatio: number;
  readonly ownPercent: string;
  readonly count: string;
  /** `이용 중 · 투찰 60건 중 41건(68%)`. 겹쳤을 때 이득이 주는 쪽은 상대라 그 비율을 함께 쓴다. 고객이 여럿인 곳이면 상태가 서로 달라 적지 않는다. */
  readonly theirs: string;
  readonly byArea: boolean;
}

export function counterpartRowOf(
  counterpart: OperatorSharedCounterpart,
  customerCount = 1
): CounterpartRow {
  const { sharedCount, ownAttemptCount, counterpartAttemptCount, counterpartBasis } = counterpart;
  const name = counterpartName(counterpart);
  const share = shareCount(counterpartBasis, counterpartAttemptCount, sharedCount);
  return {
    workspaceId: counterpart.customer.workspaceId,
    name,
    shortName: shortFirmName(name),
    ownRatio: ownAttemptCount === 0 ? 0 : sharedCount / ownAttemptCount,
    ownPercent: ownAttemptCount === 0 ? '0%' : percentText(sharedCount, ownAttemptCount),
    count: formatCount(sharedCount),
    theirs:
      customerCount === 1 ? `${STANDING_TEXT[counterpart.customer.standing]} · ${share}` : share,
    byArea: anyByArea(counterpart)
  };
}
