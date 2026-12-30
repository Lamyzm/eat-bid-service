/**
 * @module 책임: 값 배정에 묻는 입력 — 계정의 사업장, 공고 줄, 값을 묻는 까닭(열기·목록·마감 뒤) — 의 꼴을 소유한다(ADR 0142·0148).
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
  readonly valued: WorkspaceLearnedPick;
  readonly rows: readonly AccountValueAuction[];
  readonly purpose: AccountValuePurpose;
}

/**
 * 값을 묻는 까닭이다. 두 규칙이 이것을 다르게 쓴다.
 * - `open`: 공고를 열었다. `businessIds`는 확장이면 로그인한 사업장 하나, 공고 상세면 함께 보이는 사업장 전부다. `split-1`은 이 사업장에만 배정하고,
 *   `split-2`는 넣을 수 없는 지역의 사업장이어도 이 사업장이면 뒤 번호를 준다.
 * - `list`: 여러 공고를 훑는다. `split-1`은 남기지 않고 열어야 정해지는 값을 `not-opened`로 낸다. `split-2`는 여기서도 번호를 저장하고 값을 낸다.
 * - `closed`: 마감 뒤에 본다. 두 규칙 모두 남기지 않고, 받은 값이 없으면 그 사업장이 원래 받을 값을 낸다.
 */
export type AccountValuePurpose =
  | { readonly kind: "open"; readonly businessIds: readonly bigint[] }
  | { readonly kind: "list" | "closed" };
