/**
 * @module 책임: 계정의 사업장 목록을 고를 수 있는 곳(값 받는 곳)과 접어 두는 곳(값 안 받는 곳·까닭)으로 가르고 놓는 순서를 정한다.
 */
import { formatCount } from '@/shared/lib/number-format';

export interface BusinessOptionSource {
  readonly businessId: string;
  readonly name: string;
  /** 이 사업장이 eatbid 값을 받는가. 받지 않는 곳은 고를 수 없는 줄로 접는다(계정당 값 받는 곳이 정해져 있다, 12-11). */
  readonly receivesValue: boolean;
  /** 값을 받지 않는 까닭 한 줄이다. 줄에 늘어놓지 않고 hover 팁과 숨은 글로만 보인다. */
  readonly notReceivingReason?: string;
  /** 이 공고·학교의 참가제한지역에 넣을 수 있는 곳이면 위에 둔다(`preferAreaId`). 거르지 않고 순서만 바꾼다(06 §6). */
  readonly preferred?: boolean;
}

export interface BusinessOptionView {
  readonly businessId: string;
  readonly name: string;
}

export interface NotReceivingBusinessView extends BusinessOptionView {
  readonly reason: string;
}

export interface BusinessOptionsView {
  readonly receiving: readonly BusinessOptionView[];
  readonly notReceiving: readonly NotReceivingBusinessView[];
  /** 접은 줄 글 `값 안 받는 곳 N곳`. 값 안 받는 곳이 없으면 null이라 접는 줄을 그리지 않는다. */
  readonly foldLabel: string | null;
}

// 까닭을 모르면 지어내지 않는다 — 계정 설정이 값 받는 곳을 정하므로 그 사실만 말한다.
const DEFAULT_REASON = '이 계정에서 값을 받지 않는 사업장';

export function presentBusinessOptions(
  businesses: readonly BusinessOptionSource[]
): BusinessOptionsView {
  // 넣을 수 있는 곳을 먼저 두되 같은 무리 안의 순서는 받은 그대로 지킨다(정렬은 안정 정렬).
  const ordered = businesses.toSorted(
    (left, right) => Number(right.preferred === true) - Number(left.preferred === true)
  );
  const receiving = ordered
    .filter((business) => business.receivesValue)
    .map(({ businessId, name }) => ({ businessId, name }));
  const notReceiving = ordered
    .filter((business) => !business.receivesValue)
    .map(({ businessId, name, notReceivingReason }) => ({
      businessId,
      name,
      reason: notReceivingReason ?? DEFAULT_REASON
    }));
  return {
    receiving,
    notReceiving,
    foldLabel:
      notReceiving.length === 0 ? null : `값 안 받는 곳 ${formatCount(notReceiving.length, '곳')}`
  };
}
