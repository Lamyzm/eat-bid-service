/**
 * @module 책임: 넣을 공고 보이는 쪽 값 — 요청 계정의 고른 사업장들이 보이는 쪽 공고(최대 100건)마다 받을 사업장 값 칸·전국 규칙 값·표 한 칸 값을
 * 이용권을 먼저 보는 문과 확장과 같은 값 고르기로 정하고, 낸 값을 화면 장부에 남기는 use case를 소유한다(PDR-0038 결정 4, #1246).
 *
 * 보이는 쪽만 계산한다 — 마감 전 공고 전부의 값을 미리 계산하지 않는다(#1246 값 칸 범위). 목록(공개 사실)과 값(계정 응답)을 나눈 까닭은 ADR 0129
 * 결정 1이다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { CheckAuctionAmountAccess } from "../../../entitlement/application/auction-amount-access";
import { positionBids, type BidPositionResult } from "../../domain/bid-position-rule";
import { kstMonthOf } from "../../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../../domain/learned-pick-table";
import { withFirstItems } from "../../application/bid-board-cell-rows";
import type { BidBoardItemHistoryReader } from "../../application/bid-board-item-history-reader";
import type { BidDisplayLedger } from "../../application/bid-display-ledger";
import { businessValueLedgerEntries, type BusinessValueRecord } from "../../application/decide-business-value";
import { decisionForBusiness, type DecideLearnedPick, type WorkspaceBusinessRecord } from "../../application/decide-learned-pick";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import type { OpenAuctionReader, OpenAuctionRecord } from "../../application/open-auction-reader";
import { businessValueModelsFor, type BusinessValueModelsRecord } from "../../application/value-models-cell";
import {
  floorRateExcluded,
  nationalValueFor,
  noticeCellFor,
  summaryOf,
  type NoticeNationalRecord,
  type NoticeValueCellRecord,
  type NoticeValueSummaryRecord,
} from "./notice-value-cells";

/**
 * 보이는 쪽 값의 판이다. 문(이용권 먼저)·표 한 칸 규칙을 바꾸면 올린다. 값 고르기 자체의 판은 장부 줄(방법·판)이 따로 남긴다(AGENTS 7).
 */
export const NOTICE_VALUES_CALCULATION_VERSION = "notice-values-1";

export interface NoticeValueRowRecord {
  readonly auctionAttemptId: bigint;
  readonly national: NoticeNationalRecord;
  readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly cell: NoticeValueCellRecord }[];
  readonly summary: NoticeValueSummaryRecord;
  /** `include=value-models`에만 있다. */
  readonly valueModels?: readonly BusinessValueModelsRecord[];
}

export interface MyNoticeValuesRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly rows: readonly NoticeValueRowRecord[];
  readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly linked: boolean }[];
  readonly snapshotLineage: MartBuildLineage | null;
}

export interface GetMyNoticeValuesInput {
  readonly principal: ResolvedPrincipal;
  readonly auctionAttemptIds: readonly bigint[];
  /** null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: readonly bigint[] | null;
  readonly includeValueModels: boolean;
}

export class GetMyNoticeValues {
  constructor(
    private readonly auctions: OpenAuctionReader,
    private readonly decideLearnedPick: DecideLearnedPick,
    private readonly amountAccess: Pick<CheckAuctionAmountAccess, "forWorkspace">,
    private readonly itemHistory: BidBoardItemHistoryReader,
    private readonly ledger: BidDisplayLedger,
    private readonly clock: Clock,
  ) {}

  execute(input: GetMyNoticeValuesInput): Effect.Effect<MyNoticeValuesRecord, ProcurementDependencyUnavailable | RegisteredBusinessForbidden> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: GetMyNoticeValuesInput): Promise<MyNoticeValuesRecord> {
    // 요청당 한 번 읽는다. 열림 판정·맞춤 달·장부 시각이 같은 기준 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const workspaceId = input.principal.workspace.workspaceId;
    const ids = [...new Set(input.auctionAttemptIds)];
    const page = await this.openAuctions(asOf, ids);
    const valuable = page.auctions.filter((auction) => auction.baseAmount !== null && auction.floorRate === LEARNED_PICK_FLOOR_RATE);
    const gated = page.auctions.filter((auction) => !floorRateExcluded(auction));
    const [valued, access] = await Promise.all([
      this.decideLearnedPick.decideForWorkspace({
        workspaceId,
        month: kstMonthOf(asOf),
        auctionAttemptIds: valuable.map((auction) => auction.auctionAttemptId),
        withModels: input.includeValueModels,
      }),
      // 이용권을 기초금액과 상관없이 묻는다 — 문이 기초금액 확인보다 앞서야 이용권 없는 계정의 값 유무가 드러나지 않는다(#1246 E5). 하한율이
      // 값을 내는 하한율이 아닌 공고는 이용권과 상관없이 값이 없어 묻지 않는다. 판정 map에 빠진 공고는 받는다고 보지 않는다(fail-closed).
      this.amountAccess.forWorkspace({ workspaceId, auctionAttemptIds: gated.map((auction) => auction.auctionAttemptId) }),
    ]);
    const targets = selectedBusinesses(valued.businesses, input.businessIds);
    const accessOf = (auction: OpenAuctionRecord) => access.get(auction.auctionAttemptId) ?? { kind: "withheld" as const, reason: "unavailable" as const };
    const base = page.auctions.map((auction) => {
      const rule = ruleOf(auction);
      const excluded = floorRateExcluded(auction);
      return {
        auction,
        rule,
        excluded,
        national: nationalValueFor(auction, accessOf(auction), rule),
        auctionAttemptId: auction.auctionAttemptId,
        // 하한율이 값을 내는 하한율이 아닌 공고는 칸을 고르지 않는다. 공고 전체가 `floor-rate-excluded`라 줄 조립이 칸을 채운다.
        cells: excluded ? [] : targets.map((business) => ({
          registeredBusinessId: business.registeredBusinessId,
          supplierPartyId: business.supplierPartyId,
          cell: noticeCellFor({ auction, business, access: accessOf(auction), learned: decisionForBusiness(valued, business), rule }),
        })),
      };
    });
    // 첫 품목 까닭은 넣을 공고와 같은 품목 이력 한 번 읽기로 붙인다. 전국 규칙 칸이 없으면 읽지 않는다.
    const cells = await withFirstItems(base, this.itemHistory, asOf);
    const rows = base.map((row, index): NoticeValueRowRecord => {
      const rowCells: readonly NoticeValueRowRecord["businesses"][number][] = row.excluded
        ? targets.map((business) => ({ registeredBusinessId: business.registeredBusinessId, cell: { kind: "floor-rate-excluded" } }))
        : (cells[index] ?? []).map((entry) => ({ registeredBusinessId: entry.registeredBusinessId, cell: entry.cell }));
      const record: NoticeValueRowRecord = {
        auctionAttemptId: row.auctionAttemptId,
        national: row.national,
        businesses: rowCells,
        summary: summaryOf(rowCells.map((entry) => entry.cell), row.national),
      };
      if (!input.includeValueModels) return record;
      if (row.excluded) return { ...record, valueModels: [] };
      const models = businessValueModelsFor(valued, row.auction, accessOf(row.auction))
        .filter((entry) => targets.some((business) => business.registeredBusinessId === entry.registeredBusinessId));
      return { ...record, valueModels: models };
    });
    // 응답에 실은 금액은 모두 장부에 남긴다(ADR 0068). 사업장 칸은 그 업체 줄, 전국 값은 계정 줄 하나다. 장부는 던지지 않는다.
    const entries = base.flatMap((row, index) => businessValueLedgerEntries(row.auction, row.rule, shownValues(rows[index], row.national)));
    await this.ledger.record({ workspaceId, servedAt: asOf, entries });
    return {
      asOf,
      calculationVersion: NOTICE_VALUES_CALCULATION_VERSION,
      rows,
      businesses: targets.map((business) => ({ registeredBusinessId: business.registeredBusinessId, linked: business.supplierPartyId !== null })),
      snapshotLineage: page.snapshotLineage,
    };
  }

  /** 물은 공고 가운데 지금 열린 공고를 물은 순서대로 읽는다. 지역·품목 조건을 걸지 않는다. 그 사이 마감·취소된 공고는 빠진다. */
  private async openAuctions(asOf: Temporal.Instant, ids: readonly bigint[]): Promise<{ readonly auctions: readonly OpenAuctionRecord[]; readonly snapshotLineage: MartBuildLineage | null }> {
    if (ids.length === 0) return { auctions: [], snapshotLineage: null };
    const listing = await this.auctions.listOpen({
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
      limit: ids.length,
      auctionAttemptIds: ids,
    });
    if (listing.kind !== "page") throw new Error("cursor 없이 보낸 목록 조회가 cursor 오류를 냈다");
    const byId = new Map(listing.page.auctions.map((auction) => [auction.auctionAttemptId, auction]));
    return { auctions: ids.flatMap((id) => byId.get(id) ?? []), snapshotLineage: listing.page.snapshotLineage };
  }
}

/** 고른 사업장이 모두 이 계정의 것인지 본다. 하나라도 아니면 403이다 — 남의 사업장 id가 있는지 응답으로 새지 않는다. */
function selectedBusinesses(businesses: readonly WorkspaceBusinessRecord[], selected: readonly bigint[] | null): readonly WorkspaceBusinessRecord[] {
  if (selected === null) return businesses;
  const owned = new Set(businesses.map((business) => business.registeredBusinessId));
  if (selected.some((id) => !owned.has(id))) throw new RegisteredBusinessForbidden();
  return businesses.filter((business) => selected.includes(business.registeredBusinessId));
}

function ruleOf(auction: OpenAuctionRecord): BidPositionResult | null {
  if (auction.baseAmount === null) return null;
  return positionBids({
    baseAmount: auction.baseAmount,
    floorRate: auction.floorRate,
    participation: auction.bidCount === null ? null : { bidCount: auction.bidCount, observedAt: auction.observedAt },
    deadlineAt: auction.closesAt,
  });
}

/** 장부에 남길 값 칸이다. 사업장 칸의 값과 전국 값(계정 줄)이다. 같은 규칙 값은 장부에서 한 줄로 합쳐진다. */
function shownValues(row: NoticeValueRowRecord | undefined, national: NoticeNationalRecord): BusinessValueRecord[] {
  const cells = row?.businesses.flatMap((entry) => (entry.cell.kind === "value" ? [entry.cell.value] : [])) ?? [];
  return national.kind === "value" ? [...cells, national.record] : cells;
}
