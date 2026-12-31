/**
 * @module 책임: 개찰 전 넣은 공고 — 요청 계정의 고른 사업장들이 넣은 것을 확인한 공고와 넣은 금액 — 를 소유 판정과 함께 읽는 use case를 소유한다(#1334). 넣을
 * 공고 목록의 `넣음` 표시와 홈의 오늘 공고 목록이 쓴다(#1546).
 */
import type { BaseRelativeBidRate, Clock, Money, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { submittedValueOf } from "../../application/auction-ledger-row";
import { selectMyLedgerBusinesses } from "../../application/my-auction-ledger";
import type { EnteredAuctionReader, EnteredAuctionRecord as EnteredAuctionFact } from "./entered-auction-reader";

/** 싣는 공고 수의 상한이다. 공개 계약 `maxEnteredAuctions`와 같다. */
export const ENTERED_AUCTION_LIMIT = 1_000;
/**
 * 확인한 지 이만큼(일) 지난 관측은 읽지 않는다. 개찰 시각을 관측하지 못한 공고가 목록에 끝없이 남지 않게 하고, 오래 쓴 계정에서도 읽는 줄 수가 늘지 않게
 * 하는 상한이다. 투찰에서 개찰까지는 대개 며칠이라 넉넉하다.
 */
export const ENTERED_OBSERVATION_DAYS = 45;

export interface MyEnteredAuctionRecord {
  readonly auctionAttemptId: bigint;
  readonly observedAt: Temporal.Instant;
  /** 넣은 사업장이고 등록 순서다. `rate`는 기초금액 대비 %이고 기초금액을 모르면 null이다. */
  readonly bids: readonly { readonly registeredBusinessId: bigint; readonly amount: Money; readonly rate: BaseRelativeBidRate | null }[];
}

export interface MyEnteredAuctionsRecord {
  readonly asOf: Temporal.Instant;
  readonly auctions: readonly MyEnteredAuctionRecord[];
  readonly truncated: boolean;
}

export class ListMyEnteredAuctions {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly entered: EnteredAuctionReader,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly workspaceId: bigint; readonly businessIds: readonly bigint[] | null }): Effect.Effect<
    MyEnteredAuctionsRecord,
    ProcurementDependencyUnavailable | RegisteredBusinessForbidden
  > {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: { readonly workspaceId: bigint; readonly businessIds: readonly bigint[] | null }): Promise<MyEnteredAuctionsRecord> {
    const asOf = this.clock.now();
    return this.snapshot.run(async (handle) => {
      // 소유 판정을 사실 조회보다 먼저 한다. 남의 사업장 id면 403이고 넣었는지가 응답으로 새지 않는다.
      const selected = (await selectMyLedgerBusinesses(this.businesses, handle, input.workspaceId, input.businessIds))
        .map((business) => business.registeredBusinessId);
      // 상한보다 하나 더 물어야 잘렸는지 안다.
      const found = await this.entered.listBeforeOpening(handle, {
        workspaceId: input.workspaceId,
        registeredBusinessIds: selected,
        asOf,
        observedFrom: asOf.subtract({ hours: 24 * ENTERED_OBSERVATION_DAYS }),
        limit: ENTERED_AUCTION_LIMIT + 1,
      });
      return {
        asOf,
        auctions: found.slice(0, ENTERED_AUCTION_LIMIT).map((auction) => enteredRecordOf(auction, selected)),
        truncated: found.length > ENTERED_AUCTION_LIMIT,
      };
    });
  }
}

/** 넣은 사업장을 등록 순서로 세우고, 금액을 홈·결과 장부와 같은 식(`submittedValueOf`)으로 기초금액 대비 %로 옮긴다. */
function enteredRecordOf(auction: EnteredAuctionFact, selected: readonly bigint[]): MyEnteredAuctionRecord {
  const { auctionAttemptId, baseAmount, observedAt } = auction;
  return {
    auctionAttemptId,
    observedAt,
    bids: selected.flatMap((registeredBusinessId) => {
      const bid = auction.bids.find((entry) => entry.registeredBusinessId === registeredBusinessId);
      if (bid === undefined) return [];
      return [{ ...bid, rate: baseAmount === null ? null : submittedValueOf(bid.amount, baseAmount)?.rate ?? null }];
    }),
  };
}
