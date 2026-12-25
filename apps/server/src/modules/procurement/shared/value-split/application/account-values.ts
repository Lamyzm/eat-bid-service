/**
 * @module 책임: 계정 하나가 이번 응답에서 볼 사업장 × 공고 값(배정이 있으면 배정 값, 없으면 그 사업장이 원래 받을 값)을 담고, 값 모델 목록에서
 * 값을 낸 모델의 줄을 그 값에 맞추는 일을 소유한다(ADR 0142).
 *
 * 화면과 확장은 값을 직접 고르지 않고 이 객체에 묻는다. 한 곳이라도 `businessValueFor`를 따로 부르면 그 화면만 나누기 전 값을 보인다.
 */
import type { Money } from "@eatbid/domain";

import { METHOD_MODEL, type AccountValueRecord, type OpenedValueRecord } from "../../../application/decide-business-value";
import type { SelectableValueModel } from "../../../domain/value-model-selection";

type Position = Extract<AccountValueRecord, { readonly kind: "value" }>["position"];

export type SplitValue =
  | { readonly kind: "withheld" }
  | { readonly kind: "given"; readonly modelId: SelectableValueModel | null; readonly position: Position };

export class AccountValues {
  constructor(
    private readonly values: ReadonlyMap<bigint, ReadonlyMap<bigint, AccountValueRecord>>,
    private readonly splitAuctionIds: ReadonlySet<bigint> = new Set(),
  ) {}

  /** 이 사업장이 이 공고에서 볼 값이다. 묻지 않은 공고나 사업장이면 던진다 — 조용히 비우면 값이 사라진 것을 아무도 모른다. */
  of(auctionAttemptId: bigint, registeredBusinessId: bigint): AccountValueRecord {
    const value = this.values.get(auctionAttemptId)?.get(registeredBusinessId);
    if (value === undefined) throw new Error("이 응답에서 정하지 않은 공고나 사업장의 값을 물었다");
    return value;
  }

  /** 공고를 연 사업장의 값이다. 열었으면 값이 정해져 있으므로 `not-opened`가 나오면 부르는 쪽의 결함이다. */
  opened(auctionAttemptId: bigint, registeredBusinessId: bigint): OpenedValueRecord {
    const value = this.of(auctionAttemptId, registeredBusinessId);
    if (value.kind === "not-opened") throw new Error("공고를 연 요청에서 열지 않은 값을 받았다");
    return value;
  }

  /**
   * 값 모델 목록이 따라야 할 이 공고의 값이다. 나누지 않는 공고면 null이라 모델 줄을 그대로 둔다. `withheld`는 나누는 공고인데 값을 내지 않은 것이다
   * (열거나 받지 않음, 배정을 읽거나 쓰지 못함). `modelId`가 null이면 전국 규칙의 값이다. 공고 전체로 나눠 받은 값도 `withheld`다 — 모델 줄을 나란히
   * 보이면 받은 값이 자기 모델의 값인지 견줘 다른 고객이 먼저 받았는지 알 수 있다(ADR 0147).
   */
  splitOf(auctionAttemptId: bigint, registeredBusinessId: bigint): SplitValue | null {
    if (!this.splitAuctionIds.has(auctionAttemptId)) return null;
    const value = this.of(auctionAttemptId, registeredBusinessId);
    if (value.kind !== "value" || (value.source.kind === "assigned" && value.source.received === true)) return { kind: "withheld" };
    return { kind: "given", modelId: METHOD_MODEL[value.method], position: value.position };
  }
}

/** 금액을 견주는 열쇠다. `Money`는 소수 두 자리로 고정한 글자라 같은 금액이면 글자가 같다(`canonicalDecimal`). */
export function amountKey(amount: Money): string {
  return amount.amount;
}
