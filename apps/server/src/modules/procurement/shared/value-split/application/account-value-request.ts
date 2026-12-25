/**
 * @module 책임: 값 배정에 묻는 입력 — 계정의 사업장, 공고 줄, 값을 묻는 까닭(열기·받기·목록·마감 뒤) — 의 꼴을 소유한다(ADR 0142·0147).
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
 * 값을 묻는 까닭이다. 배정이 없는 사업장을 어떻게 할지가 다르다.
 * - `open`: 공고를 열었다. 한 계정 안에서 나누면 `businessIds`의 사업장에 배정해 남긴다. 확장은 로그인한 사업장 하나, 공고 상세는 함께 보이는 사업장
 *   전부다. 공고 전체로 나누면 남기지 않고 `not-received`로 낸다 — 화면을 여는 조회가 순서를 가져가면 안 넣을 공고의 앞 값이 비어 나간다.
 * - `receive`: `값 받기`를 눌렀다. 나누는 범위와 상관없이 `businessIds`의 사업장에 배정해 남긴다.
 * - `list`: 여러 공고를 훑는다. 남기지 않고, 열거나 받아야 정해지는 값은 `not-opened`로 낸다. 한 계정 안에서 나누면 사업장이 하나인 계정은 나눌 상대가 없어
 *   열었을 때의 값을 미리 낸다.
 * - `closed`: 마감 뒤에 본다. 남기지 않고 그 사업장이 원래 받을 값을 낸다.
 */
export type AccountValuePurpose =
  | { readonly kind: "open" | "receive"; readonly businessIds: readonly bigint[] }
  | { readonly kind: "list" | "closed" };
