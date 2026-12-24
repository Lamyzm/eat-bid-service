/**
 * @module 책임: 계정 하나가 이번 응답에서 볼 사업장 × 공고 값(배정이 있으면 배정 값, 없으면 그 사업장이 원래 받을 값)을 담고, 값 모델 목록의 모델별 값도
 * 형제 사업장의 값과 겹치지 않게 맞추는 일을 소유한다(ADR 0140).
 *
 * 화면과 확장은 값을 직접 고르지 않고 이 객체에 묻는다. 한 곳이라도 `businessValueFor`를 따로 부르면 그 화면만 나누기 전 값을 보인다.
 */
import type { Money } from "@eatbid/domain";

import type { BusinessValueRecord } from "../../../application/decide-business-value";
import { SELECTABLE_VALUE_MODELS, type SelectableValueModel } from "../../../domain/value-model-selection";

type ValueRecord = Extract<BusinessValueRecord, { readonly kind: "value" }>;
type Position = ValueRecord["position"];
export type ModelPositions = Readonly<Record<SelectableValueModel, Position | null>>;

const METHOD_MODEL: Readonly<Record<ValueRecord["method"], SelectableValueModel | null>> = {
  learned: "k2",
  "segment-pick": "v6",
  "market-pick": "b0",
  "national-rule": null,
};

export interface SplitAuctionValues {
  /** 이 공고의 번호 순서다. */
  readonly turn: readonly bigint[];
  /** 이 계정에 이미 배정한 값 전부다. 빠진 사업장의 값도 든다. */
  readonly positions: readonly Position[];
  /** 쓰인 값들을 피해 고른 다음 값이다. 고를 칸이 없으면 null이다. */
  readonly nextPosition: (used: readonly Position[]) => Position | null;
}

export class AccountValues {
  constructor(
    private readonly values: ReadonlyMap<bigint, ReadonlyMap<bigint, BusinessValueRecord>>,
    private readonly splits: ReadonlyMap<bigint, SplitAuctionValues> = new Map(),
  ) {}

  /** 이 사업장이 이 공고에서 볼 값이다. 묻지 않은 공고나 사업장이면 던진다 — 조용히 비우면 값이 사라진 것을 아무도 모른다. */
  of(auctionAttemptId: bigint, registeredBusinessId: bigint): BusinessValueRecord {
    const value = this.values.get(auctionAttemptId)?.get(registeredBusinessId);
    if (value === undefined) throw new Error("이 응답에서 정하지 않은 공고나 사업장의 값을 물었다");
    return value;
  }

  /**
   * 모델별 값이다. 나누지 않은 공고는 받은 그대로다. 나눈 공고에서는 값을 낸 모델의 줄이 배정 값과 같고, 다른 모델의 값이 형제 사업장의 배정 값이나 같은
   * 모델의 앞 사업장 값과 같은 금액이면 다음 값으로 옮긴다.
   */
  modelsOf(auctionAttemptId: bigint, raw: ReadonlyMap<bigint, ModelPositions>): ReadonlyMap<bigint, ModelPositions> {
    const split = this.splits.get(auctionAttemptId);
    if (split === undefined) return raw;
    const result = new Map([...raw].map(([id, positions]): [bigint, Record<SelectableValueModel, Position | null>] => [id, { ...positions }]));
    for (const modelId of SELECTABLE_VALUE_MODELS) {
      const used = [...split.positions];
      const amounts = new Set(used.map((position) => amountKey(position.amount)));
      for (const id of split.turn) {
        const lines = result.get(id);
        if (lines === undefined) continue;
        const value = this.of(auctionAttemptId, id);
        if (value.kind === "value" && METHOD_MODEL[value.method] === modelId) {
          lines[modelId] = value.position;
          continue;
        }
        const position = lines[modelId];
        if (position === null) continue;
        const separate = amounts.has(amountKey(position.amount)) ? split.nextPosition(used) : position;
        lines[modelId] = separate;
        if (separate === null) continue;
        used.push(separate);
        amounts.add(amountKey(separate.amount));
      }
    }
    return result;
  }
}

/** 금액을 견주는 열쇠다. `Money`는 소수 두 자리로 고정한 글자라 같은 금액이면 글자가 같다(`canonicalDecimal`). */
export function amountKey(amount: Money): string {
  return amount.amount;
}
