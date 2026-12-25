/**
 * @module 책임: 열린 공고 하나에서 고른 사업장이 값을 받게 하고 사업장마다 받았는지를 정하는 use case를 소유한다(`값 받기`, ADR 0147).
 *
 * 값을 정하는 규칙은 `DecideAccountValues`에 있다. 여기서는 공고와 이용권 같은 재료를 값 조회와 같은 계산(`ComputeNoticeValueRows`)에 맡긴다 — 재료가 다르면 받은
 * 값과 조회가 보이는 값이 어긋난다. 조회는 값을 정하지 않으므로 화면을 미리 받아 두거나 링크를 열어 보는 것만으로는 순서를 차지하지 않는다.
 *
 * 화면 장부(ADR 0068)는 쓰지 않는다. 장부는 화면이 보인 값의 기록이고, 받은 값은 바로 뒤의 조회가 보이면서 남긴다.
 */
import { Effect } from "effect";
import type { Clock } from "@eatbid/domain";

import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { OpenAuctionReader } from "../../application/open-auction-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { kstMonthOf } from "../../domain/kst-month";
import type { NoticeValueCellRecord } from "../../shared/notice-value/application/notice-value-cells";
import { noticeValueAuctionOfOpen, type ComputeNoticeValueRows } from "../../shared/notice-value/application/notice-value-rows";
import { openAuctionsById } from "../../shared/open-auction/application/open-auctions-by-id";

export interface ReceiveAuctionValuesInput {
  readonly principal: ResolvedPrincipal;
  readonly auctionAttemptId: bigint;
  readonly businessIds: readonly bigint[];
}

export type ReceivedResult = "received" | "floor-rate-excluded" | "no-pass" | "not-computed" | "not-offered";

export type ReceiveAuctionValuesRecord =
  | { readonly state: "not-open" }
  | { readonly state: "open"; readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly result: ReceivedResult }[] };

export class ReceiveAuctionValues {
  constructor(
    private readonly openAuctions: OpenAuctionReader,
    private readonly rows: Pick<ComputeNoticeValueRows, "compute">,
    private readonly clock: Clock,
  ) {}

  execute(input: ReceiveAuctionValuesInput): Effect.Effect<ReceiveAuctionValuesRecord, ProcurementDependencyUnavailable | RegisteredBusinessForbidden> {
    return Effect.tryPromise({
      try: () => this.receive(input),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async receive({ principal, auctionAttemptId, businessIds }: ReceiveAuctionValuesInput): Promise<ReceiveAuctionValuesRecord> {
    const asOf = this.clock.now();
    const open = (await openAuctionsById(this.openAuctions, asOf, [auctionAttemptId])).auctions[0];
    if (open === undefined) return { state: "not-open" };
    const computed = await this.rows.compute({
      workspaceId: principal.workspace.workspaceId,
      month: kstMonthOf(asOf),
      asOf,
      auctions: [noticeValueAuctionOfOpen(open)],
      businessIds: [...new Set(businessIds)],
      includeValueModels: false,
      shownNational: false,
      purpose: "receive",
    });
    return {
      state: "open",
      businesses: (computed.rows[0]?.businesses ?? []).map(({ registeredBusinessId, cell }) => ({ registeredBusinessId, result: resultOf(cell) })),
    };
  }
}

/** 받기를 마쳤는데도 안 받은 상태면 값을 정하지 못한 것이다. 다시 누르게 `not-computed`로 낸다. */
function resultOf(cell: NoticeValueCellRecord): ReceivedResult {
  switch (cell.kind) {
    case "value": return "received";
    case "not-opened":
    case "not-received": return "not-computed";
    default: return cell.kind;
  }
}
