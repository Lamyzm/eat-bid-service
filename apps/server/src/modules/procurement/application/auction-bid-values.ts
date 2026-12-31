/**
 * @module 책임: 열린 공고 하나에 계정의 등록 사업장마다 받을 값 칸(`getMyAuctionBidValues`, 학교 화면의 지금 열린 공고가 쓴다)을 넣을 공고와 같은 판정으로
 * 정하고 보인 값을 화면 장부에 남기는 use case를 소유한다(06 §6.1 ②, #931).
 *
 * 값을 새로 고르지 않는다. 넣을 공고의 사업장 칸 조립(`businessCellRows`)을 공고 한 줄에 그대로 쓴다 — 받지 않는 사업장·지역 밖·이용권·하한
 * 88%(`not-offered`)·전국 값 까닭까지 같은 순서라 두 화면이 같은 공고에 다른 값을 보이지 않는다(ADR 0076 결정 6). 사업장 하나씩 묻던
 * `getMyBusinessBidValue`의 장부 기록도 같은 자리(`ledgerEntries`)에서 남는다.
 */
import { businessValueModelsFor, type BusinessValueModelsRecord } from "./value-models-cell";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import type { CheckAuctionAmountAccess } from "../../entitlement/application/auction-amount-access";
import { positionBids } from "../domain/bid-position-rule";
import { kstMonthOf } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import type { BidBoardBusinessCellRecord } from "./bid-board-cells";
import { businessCellRows } from "./bid-board-cell-rows";
import type { BidBoardItemHistoryReader } from "./bid-board-item-history-reader";
import type { BidDisplayLedger } from "./bid-display-ledger";
import type { BusinessAreaReader } from "./business-area-reader";
import type { DecideLearnedPick, WorkspaceLearnedPick } from "./decide-learned-pick";
import { ProcurementDependencyUnavailable } from "./failures";
import { businessAreaWindowOf } from "./get-my-bid-board";
import type { OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";
import type { AccountValueGate } from "../shared/value-split/application/account-value-gate";

export type MyAuctionBidValuesRecord =
  | { readonly state: "not-open" }
  | {
    readonly state: "open";
    readonly cells: readonly BidBoardBusinessCellRecord[];
    /** 칸에 실린 학습 맞춤 값을 만든 값 build의 산출 시각이다. 학습 값이 하나도 없으면 null이다. */
    readonly computedAt: Temporal.Instant | null;
    readonly asOf: Temporal.Instant;
    /** 사업장마다 이번 달 선정과 모델별 값·성적이다(`include=value-models`, ADR 0124). 요청하지 않았으면 없다. */
    readonly valueModels?: readonly BusinessValueModelsRecord[];
  };

/** 열린 공고 스냅샷에서 이 공고 하나만 묻는다. 지역·품목 조건을 걸지 않는다 — 사업장 지역은 칸이 따로 가린다. */
async function findOpenAuction(reader: OpenAuctionReader, asOf: Temporal.Instant, auctionAttemptId: bigint): Promise<OpenAuctionRecord | null> {
  const listing = await reader.listOpen({
    asOf,
    sidoCodeValueId: null,
    sigunguCodeValueIds: null,
    includeUnknownRegion: false,
    eligibilityAreaCodeValueIds: null,
    itemAtoms: null,
    includeUnknownItem: false,
    searchText: null,
    onlyWithoutBids: false,
    closesWithinHours: null,
    closesOnKst: null,
    announcedOnKst: null,
    baseAmountMin: null,
    baseAmountMax: null,
    cursor: null,
    limit: 1,
    auctionAttemptIds: [auctionAttemptId],
  });
  if (listing.kind !== "page") throw new Error("cursor 없이 보낸 목록 조회가 cursor 오류를 냈다");
  return listing.page.auctions.find((candidate) => candidate.auctionAttemptId === auctionAttemptId) ?? null;
}

/**
 * 칸에 학습 값이 실린 업체의 값 build다. 계정의 업체들은 같은 활성 값 build를 읽으므로 처음 만난 것을 쓴다. 번호로 받은 값은 번호를 정할 때 그 목록을
 * 계산한 build의 시각이다. 활성 build의 시각을 쓰면 줄을 옮겨 담을 때마다 다시 계산한 것처럼 보인다(ADR 0148).
 */
function computedAtOf(valued: WorkspaceLearnedPick, cells: readonly BidBoardBusinessCellRecord[]): Temporal.Instant | null {
  for (const entry of cells) {
    if (entry.cell.kind !== "value" || entry.cell.value.method !== "learned" || entry.supplierPartyId === null) continue;
    const { source } = entry.cell.value;
    if (source.kind === "assigned" || source.kind === "unassigned") {
      const recorded = source.entry?.basisObservedThrough ?? null;
      if (recorded !== null) return recorded;
      continue;
    }
    const decision = valued.firms.get(entry.supplierPartyId);
    const computedAt = decision?.kind === "on" ? decision.values?.valueBuild?.computedAt ?? null : null;
    if (computedAt !== null) return computedAt;
  }
  return null;
}

export class GetMyAuctionBidValues {
  constructor(
    private readonly auctions: OpenAuctionReader,
    private readonly decideLearnedPick: DecideLearnedPick,
    private readonly amountAccess: Pick<CheckAuctionAmountAccess, "forWorkspace">,
    private readonly businessAreas: BusinessAreaReader,
    private readonly itemHistory: BidBoardItemHistoryReader,
    private readonly ledger: BidDisplayLedger,
    private readonly clock: Clock,
    private readonly accountValues: AccountValueGate,
  ) {}

  execute(input: { readonly principal: ResolvedPrincipal; readonly auctionAttemptId: bigint; readonly includeValueModels?: boolean }): Effect.Effect<
    MyAuctionBidValuesRecord,
    ProcurementDependencyUnavailable
  > {
    return Effect.tryPromise({ try: () => this.read(input), catch: (cause) => new ProcurementDependencyUnavailable(cause) });
  }

  private async read(input: {
    readonly principal: ResolvedPrincipal;
    readonly auctionAttemptId: bigint;
    readonly includeValueModels?: boolean;
  }): Promise<MyAuctionBidValuesRecord> {
    // 요청당 한 번 읽는다. 열림 판정·맞춤 달·장부 시각이 같은 기준 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const workspaceId = input.principal.workspace.workspaceId;
    const auction = await findOpenAuction(this.auctions, asOf, input.auctionAttemptId);
    if (auction === null) return { state: "not-open" };
    const { baseAmount, floorRate } = auction;
    const valuable = baseAmount !== null && floorRate === LEARNED_PICK_FLOOR_RATE;
    const [businesses, valued, access] = await Promise.all([
      this.businessAreas.read(workspaceId, businessAreaWindowOf(asOf)),
      this.decideLearnedPick.decideForWorkspace({
        workspaceId, month: kstMonthOf(asOf), auctionAttemptIds: valuable ? [auction.auctionAttemptId] : [], withModels: input.includeValueModels === true,
      }),
      // 순서가 권한 경계다: 계정 이용권·자리 배정을 확인한 뒤에만 금액을 내고, 응답한 값을 장부에 남긴다(ADR 0071 결정 3, ADR 0089 결정 1).
      // 판정 map에 빠진 공고는 받는다고 보지 않는다(넣을 공고와 같은 fail-closed).
      baseAmount === null
        ? Promise.resolve(null)
        : this.amountAccess.forWorkspace({ workspaceId, auctionAttemptIds: [auction.auctionAttemptId] })
          .then((map) => map.get(auction.auctionAttemptId) ?? { kind: "withheld" as const, reason: "unavailable" as const }),
    ]);
    const rule = baseAmount === null ? null : positionBids({
      baseAmount,
      floorRate,
      participation: auction.bidCount === null ? null : { bidCount: auction.bidCount, observedAt: auction.observedAt },
      deadlineAt: auction.closesAt,
    });
    // 학교 화면이 열린 공고를 훑을 때 묻는다. 공고를 연 것이 아니다.
    const values = await this.accountValues.decide({ workspaceId, asOf, valued, rows: [{ auction, access, rule }], purpose: { kind: "list" } });
    const rows = await businessCellRows({
      rows: [{ auction, rule }],
      valued,
      values,
      businesses,
      selectedBusinessIds: null,
      itemHistory: this.itemHistory,
      asOf,
    });
    const cells = rows.cells[0] ?? [];
    // 장부는 던지지 않는다 — 실패해도 이 응답은 그대로 나간다(ADR 0068). 이 칸이 보인 값만 남긴다.
    await this.ledger.record({ workspaceId, servedAt: asOf, entries: rows.ledgerEntries });
    const record = { state: "open" as const, cells, computedAt: computedAtOf(valued, cells), asOf };
    return input.includeValueModels === true ? { ...record, valueModels: businessValueModelsFor(valued, auction, access, values) } : record;
  }
}
