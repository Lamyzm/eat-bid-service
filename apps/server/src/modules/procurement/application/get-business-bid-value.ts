/**
 * @module 책임: 확장 사이드 패널이 묻는 "등록 사업장 하나가 eaT 공고번호 하나에 넣을 값"을, 등록 소유 판정·열린 공고 찾기·계정
 * 이용권 확인과 넣을 공고와 같은 사업장 값 칸 판정으로 정하고 보인 값을 화면 장부에 남기는 use case를 소유한다(#270·#533,
 * ADR 0071·0076·0078).
 *
 * 값을 새로 고르지 않는다. 넣을 공고의 사업장 칸과 같은 판정(`DecideAccountValues`)을 공고 하나에 쓴다 — 두 화면이 같은 공고에 다른 값을
 * 보이면 사장님은 어느 값을 넣어야 할지 모른다.
 */
import { businessValueModelsFor, type BusinessValueModelsRecord } from "./value-models-cell";
import type { Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, RegisteredBusinessNotFound } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { CheckAuctionAmountAccess } from "../../entitlement/application/auction-amount-access";
import { positionBids } from "../domain/bid-position-rule";
import { kstMonthOf } from "../domain/kst-month";
import type { BidDisplayLedger } from "./bid-display-ledger";
import { businessValueLedgerEntries, type OpenedValueRecord } from "./decide-business-value";
import type { DecideLearnedPick } from "./decide-learned-pick";
import { ProcurementDependencyUnavailable } from "./failures";
import { findOpenAuctionByBidNo } from "./open-auction-by-bid-number";
import type { OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";
import type { DecideAccountValues } from "../shared/value-split/application/decide-account-values";

export interface GetBusinessBidValueInput {
  readonly principal: ResolvedPrincipal;
  readonly registeredBusinessId: bigint;
  /** eaT 화면에서 읽은 공고번호-차수다. 계약 schema가 꼴을 이미 확인했다. */
  readonly bidNo: string;
  /** 이 사업장의 이번 달 선정과 모델별 값·성적도 만든다(`include=value-models`, ADR 0124). */
  readonly includeValueModels?: boolean;
}

/**
 * 공고를 못 찾은 것과 값 칸을 따져 본 것 둘이다. 값 칸은 넣을 공고의 사업장 칸과 같은 판정(`DecideAccountValues`)이다 — 이용권 없음,
 * 계산 전 같은 까닭도 그 칸이 말한다(#533).
 */
export type BusinessBidValueRecord =
  | { readonly state: "auction-not-found" }
  | {
    readonly state: "valued";
    readonly auction: OpenAuctionRecord;
    readonly value: OpenedValueRecord;
    /** 요청하지 않았으면 없다. 업체로 이어지지 않았거나 재료를 못 읽었으면 null이다. */
    readonly valueModels?: BusinessValueModelsRecord | null;
  };

export class GetBusinessBidValue {
  constructor(
    private readonly readSnapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly auctions: OpenAuctionReader,
    private readonly decideLearnedPick: DecideLearnedPick,
    private readonly clock: Clock,
    private readonly ledger: BidDisplayLedger,
    private readonly amountAccess: Pick<CheckAuctionAmountAccess, "forWorkspace">,
    private readonly accountValues: DecideAccountValues,
  ) {}

  execute(input: GetBusinessBidValueInput): Effect.Effect<
    BusinessBidValueRecord,
    ProcurementDependencyUnavailable | RegisteredBusinessNotFound | RegisteredBusinessForbidden
  > {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessNotFound || cause instanceof RegisteredBusinessForbidden
        ? cause
        : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: GetBusinessBidValueInput): Promise<BusinessBidValueRecord> {
    // 요청당 한 번 읽는다. 열림 판정과 맞춤 달이 같은 기준 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const workspaceId = input.principal.workspace.workspaceId;
    // 소유 판정을 공고보다 먼저 한다. 남의 사업장 id로 물었을 때 공고 유무가 응답 status로 새지 않는다.
    const lookup = await this.readSnapshot.run((snapshot) =>
      this.businesses.find(snapshot, { workspaceId, registeredBusinessId: input.registeredBusinessId }));
    if (lookup.kind === "not-found") throw new RegisteredBusinessNotFound();
    if (lookup.kind === "forbidden") throw new RegisteredBusinessForbidden();

    const auction = await findOpenAuctionByBidNo(this.auctions, asOf, input.bidNo);
    if (auction === null) return { state: "auction-not-found" };

    const { baseAmount, floorRate } = auction;
    // 등록 목록과 업체 결정은 한 스냅샷에서 본다. 위 소유 판정과 시점이 갈려도 값 칸은 그 순간의 목록으로 정한다.
    const [valued, access] = await Promise.all([
      this.decideLearnedPick.decideForWorkspace({
        workspaceId,
        month: kstMonthOf(asOf),
        auctionAttemptIds: baseAmount === null ? [] : [auction.auctionAttemptId],
        withModels: input.includeValueModels === true,
      }),
      // 순서가 권한 경계다: 계정 이용권을 확인한 뒤에만 금액을 내고, 응답한 값을 장부에 남긴다(ADR 0089 결정 1).
      baseAmount === null
        ? Promise.resolve(null)
        : this.amountAccess.forWorkspace({ workspaceId, auctionAttemptIds: [auction.auctionAttemptId] })
          .then((map) => map.get(auction.auctionAttemptId) ?? { kind: "withheld" as const, reason: "unavailable" as const }),
    ]);
    const business = valued.businesses.find((entry) => entry.registeredBusinessId === input.registeredBusinessId);
    // 소유 판정 뒤 결정 스냅샷 사이에 등록이 빠졌다. 자리를 모르는 채로 값을 내지 않는다.
    if (business === undefined) return { state: "valued", auction, value: { kind: "not-computed" } };
    const rule = baseAmount === null ? null : positionBids({
      baseAmount,
      floorRate,
      participation: auction.bidCount === null ? null : { bidCount: auction.bidCount, observedAt: auction.observedAt },
      deadlineAt: auction.closesAt,
    });
    // 확장이 연 사업장 하나만 배정한다. 열지 않은 사업장에 미리 값을 주지 않는다(ADR 0142). 공고 전체로 나누는 서버는 배정하지 않고 `not-received`다.
    const values = await this.accountValues.decide({ workspaceId, asOf, valued, rows: [{ auction, access, rule }], purpose: { kind: "open", businessIds: [business.registeredBusinessId] } });
    const value = values.opened(auction.auctionAttemptId, business.registeredBusinessId);
    // 장부는 던지지 않는다 — 실패해도 이 응답은 그대로 나간다(ADR 0068).
    await this.ledger.record({ workspaceId, servedAt: asOf, entries: businessValueLedgerEntries(auction, rule, [value]) });
    if (input.includeValueModels !== true) return { state: "valued", auction, value };
    const models = businessValueModelsFor(valued, auction, access, values).find((entry) => entry.registeredBusinessId === input.registeredBusinessId);
    return { state: "valued", auction, value, valueModels: models ?? null };
  }
}
