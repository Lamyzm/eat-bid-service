/**
 * @module 책임: 계정 하나가 이번 응답에서 볼 사업장 × 공고 값(배정이 있으면 배정 값, 없으면 그 사업장이 원래 받을 값)을 담고, 값 모델 목록에서
 * 값을 낸 모델의 줄을 그 값에 맞추는 일을 소유한다(ADR 0142).
 *
 * 화면과 확장은 값을 직접 고르지 않고 이 객체에 묻는다. 한 곳이라도 `businessValueFor`를 따로 부르면 그 화면만 나누기 전 값을 보인다.
 */
import type { Money } from "@eatbid/domain";

import type { BusinessValueRecord } from "../../../application/decide-business-value";
import type { SelectableValueModel } from "../../../domain/value-model-selection";

type ValueRecord = Extract<BusinessValueRecord, { readonly kind: "value" }>;
type Position = ValueRecord["position"];
export type ModelPositions = Readonly<Record<SelectableValueModel, Position | null>>;

const METHOD_MODEL: Readonly<Record<ValueRecord["method"], SelectableValueModel | null>> = {
  learned: "k2",
  "segment-pick": "v6",
  "market-pick": "b0",
  "national-rule": null,
};

export class AccountValues {
  constructor(
    private readonly values: ReadonlyMap<bigint, ReadonlyMap<bigint, BusinessValueRecord>>,
    private readonly splitAuctionIds: ReadonlySet<bigint> = new Set(),
  ) {}

  /** 이 사업장이 이 공고에서 볼 값이다. 묻지 않은 공고나 사업장이면 던진다 — 조용히 비우면 값이 사라진 것을 아무도 모른다. */
  of(auctionAttemptId: bigint, registeredBusinessId: bigint): BusinessValueRecord {
    const value = this.values.get(auctionAttemptId)?.get(registeredBusinessId);
    if (value === undefined) throw new Error("이 응답에서 정하지 않은 공고나 사업장의 값을 물었다");
    return value;
  }

  /**
   * 모델별 값이다. 배정한 값을 낸 모델의 줄은 배정 값과 같고, 다른 모델의 값은 그 모델이 낸 그대로다. 값을 내지 못한 모델의 줄은 비워 둔다. 다른 모델의 줄은 참고로 보이는 숫자라 옮기면
   * 모델이 내지 않은 값을 그 모델 이름으로 보이게 된다.
   */
  modelsOf(auctionAttemptId: bigint, raw: ReadonlyMap<bigint, ModelPositions>): ReadonlyMap<bigint, ModelPositions> {
    if (!this.splitAuctionIds.has(auctionAttemptId)) return raw;
    return new Map([...raw].map(([id, positions]) => {
      const value = this.of(auctionAttemptId, id);
      const modelId = value.kind === "value" ? METHOD_MODEL[value.method] : null;
      return [id, value.kind === "value" && modelId !== null && positions[modelId] !== null ? { ...positions, [modelId]: value.position } : positions];
    }));
  }
}

/** 금액을 견주는 열쇠다. `Money`는 소수 두 자리로 고정한 글자라 같은 금액이면 글자가 같다(`canonicalDecimal`). */
export function amountKey(amount: Money): string {
  return amount.amount;
}
