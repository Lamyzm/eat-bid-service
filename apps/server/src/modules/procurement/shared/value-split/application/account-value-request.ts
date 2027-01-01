/**
 * @module 책임: 값을 묻는 입력(계정의 사업장, 공고 줄, 값을 묻는 때)의 꼴을 소유한다(ADR 0148·0156).
 */
import type { BidRate, Money, Temporal } from "@eatbid/domain";

import type { AuctionAmountAccess } from "../../../../entitlement/application/auction-amount-access";
import type { WorkspaceLearnedPick } from "../../../application/decide-learned-pick";
import type { BidPositionResult } from "../../../domain/bid-position-rule";

export interface AccountValueAuction {
  readonly auction: { readonly auctionAttemptId: bigint; readonly baseAmount: Money | null; readonly floorRate: BidRate | null };
  readonly access: AuctionAmountAccess | null;
  readonly rule: BidPositionResult | null;
}

export interface DecideAccountValuesInput {
  readonly workspaceId: bigint;
  readonly asOf: Temporal.Instant;
  /** 값을 물을 계정의 사업장이다. 관문은 업체마다의 다른 재료를 보지 않는다. */
  readonly valued: Pick<WorkspaceLearnedPick, "businesses">;
  readonly rows: readonly AccountValueAuction[];
  readonly purpose: AccountValuePurpose;
}

/**
 * 값을 묻는 때다.
 * - `open`: 공고를 열었다. `businessIds`는 확장이면 로그인한 사업장 하나, 공고 상세면 함께 보이는 사업장 전부다.
 * - `list`: 여러 공고를 훑는다. `open`과 마찬가지로 번호를 저장하고 값을 낸다.
 * - `closed`: 마감 뒤에 본다. 번호를 새로 저장하지 않고, 받은 값이 없으면 그 사업장이 원래 받을 값을 낸다. `opened`는 이 계정이 마감 전에 번호를 본 적이 있는가다.
 *   본 적이 없으면 저장된 번호가 있어도 없는 것으로 답한다. 그 번호는 다른 고객이 공고를 열어 정해진 것이라, 쓰면 그 공고에서만 값이 달라진다(ADR 0156 결정 2).
 */
export type AccountValuePurpose =
  | { readonly kind: "open"; readonly businessIds: readonly bigint[] }
  | { readonly kind: "list" }
  | { readonly kind: "closed"; readonly opened: boolean };
