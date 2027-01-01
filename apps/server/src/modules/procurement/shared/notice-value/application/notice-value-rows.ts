/**
 * @module 책임: 공고 여럿에 계정의 고른 사업장마다 받을 값 칸·공고의 전국 규칙 값·표 한 칸 값을 이용권을 먼저 보는 문과 확장과 같은 값 고르기로 한 번에
 * 정하고, 응답에 실을 금액의 화면 장부 줄을 만드는 계산을 소유한다. 넣을 공고 보이는 쪽 값(지금 열린 공고)과 공고 상세 개찰 전 값(지금, 또는 마감
 * 시각 기준)이 같은 계산을 써야 같은 공고에 같은 값을 보인다(PDR-0038 결정 4, #1246·#1245).
 *
 * 장부에 남길지는 부르는 쪽이 정한다 — 지금 보이는 값은 남기고, 마감 뒤에 마감 시각 기준으로 다시 고른 값은 그때 보인 값이 아니라 남기지 않는다.
 */
import type { BidRate, Money, Temporal } from "@eatbid/domain";

import type { CheckAuctionAmountAccess } from "../../../../entitlement/application/auction-amount-access";
import { withFirstItems } from "../../../application/bid-board-cell-rows";
import type { BidBoardItemHistoryReader } from "../../../application/bid-board-item-history-reader";
import type { BidDisplayEntry } from "../../../application/bid-display-ledger";
import { businessValueLedgerEntries, type BusinessValueRecord } from "../../../application/decide-business-value";
import { marketForBusiness, type DecideLearnedPick } from "../../../application/decide-learned-pick";
import { pickMyLedgerBusinesses, type MyLedgerBusiness } from "../../../application/my-auction-ledger";
import type { OpenAuctionRecord } from "../../../application/open-auction-reader";
import { businessValueModelsFor, type BusinessValueModelsRecord } from "../../../application/value-models-cell";
import { positionBids, type BidPositionResult } from "../../../domain/bid-position-rule";
import type { KstMonth } from "../../../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import type { AccountValuePurpose } from "../../value-split/application/account-value-request";
import type { AccountValueGate } from "../../value-split/application/account-value-gate";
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
 * 값을 고를 공고의 재료다. 지금 열린 공고 스냅숏에서 오거나, 마감 뒤라면 공고 사실(기초금액·하한율·마감 전 마지막 참여 수 관측)에서 온다. 참여 수를
 * 관측하지 못했으면 null이고, 그 공고의 전국 규칙은 계산 전(`not-computed`)이다.
 */
export interface NoticeValueAuction {
  readonly auctionAttemptId: bigint;
  readonly baseAmount: Money | null;
  readonly floorRate: BidRate | null;
  readonly participation: { readonly bidCount: number; readonly observedAt: Temporal.Instant } | null;
  readonly closesAt: Temporal.Instant | null;
}

/** 열린 공고 스냅숏의 한 줄을 값 칸 재료로 옮긴다. 참여 수의 마지막 관측과 그 시각이 규칙의 대역을 고른다. */
export function noticeValueAuctionOfOpen(auction: OpenAuctionRecord): NoticeValueAuction {
  return {
    auctionAttemptId: auction.auctionAttemptId,
    baseAmount: auction.baseAmount,
    floorRate: auction.floorRate,
    participation: auction.bidCount === null ? null : { bidCount: auction.bidCount, observedAt: auction.observedAt },
    closesAt: auction.closesAt,
  };
}

export interface NoticeValueRowRecord {
  readonly auctionAttemptId: bigint;
  readonly national: NoticeNationalRecord;
  readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly cell: NoticeValueCellRecord }[];
  readonly summary: NoticeValueSummaryRecord;
  /** `includeValueModels`에만 있다. */
  readonly valueModels?: readonly BusinessValueModelsRecord[];
}

/** 값을 묻는 때다. 공고를 연 사업장은 `businessIds`에서 알아 따로 적지 않는다. */
export type NoticeValuePurpose = { readonly kind: "open" } | Exclude<AccountValuePurpose, { readonly kind: "open" }>;

export interface NoticeValueRowsInput {
  readonly workspaceId: bigint;
  /** 학습 맞춤 값을 고를 KST 달이다. 지금 보이는 값은 지금의 달, 마감 시각 기준 값은 마감 시각의 달이다. */
  readonly month: KstMonth;
  /** 첫 품목 까닭을 셀 기준 시각이다(그 전 품목 이력만 본다). */
  readonly asOf: Temporal.Instant;
  readonly auctions: readonly NoticeValueAuction[];
  /** null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: readonly bigint[] | null;
  readonly includeValueModels: boolean;
  /**
   * 응답이 공고의 전국 규칙 값(`national`)을 따로 싣는가다. 싣지 않는 화면(공고 상세 개찰 전 칸)은 그 값을 장부 줄에서 뺀다 — 장부는 "보인 값"의
   * 기록이라 보이지 않은 값을 남기면 복기가 보이지 않은 값을 대조한다(ADR 0068). 사업장 칸이 전국 규칙으로 물러선 값은 그 칸이 보이므로 남는다.
   */
  readonly shownNational: boolean;
  /** `closed`가 아니면 번호가 없는 사업장에 번호를 저장한다(ADR 0148). */
  readonly purpose: NoticeValuePurpose;
  /**
   * 참이면 지금의 이용권과 자리를 묻지 않고 모두 볼 수 있는 것으로 고른다. 지난 공고에서 화면 장부의 전국 줄을 이 사업장이 본 것인지 가릴 때만 쓴다. 이렇게
   * 고른 금액은 응답에 싣지 않는다.
   */
  readonly ignoresAccess?: true;
}

export interface NoticeValueRows {
  readonly rows: readonly NoticeValueRowRecord[];
  /** 고른 사업장이다(등록 순). */
  readonly businesses: readonly MyLedgerBusiness[];
  /** 응답에 실을 금액의 화면 장부 줄이다. 사업장 칸은 그 업체 줄, 전국 값은 계정 줄 하나다. 남길지는 부르는 쪽이 정한다. */
  readonly ledgerEntries: readonly BidDisplayEntry[];
}

export class ComputeNoticeValueRows {
  constructor(
    private readonly decideLearnedPick: DecideLearnedPick,
    private readonly amountAccess: Pick<CheckAuctionAmountAccess, "forWorkspace">,
    private readonly itemHistory: BidBoardItemHistoryReader,
    private readonly accountValues: AccountValueGate,
  ) {}

  /**
   * `purpose`가 `closed`가 아니면 읽기만 하지 않는다. 이 공고가 열린 사업장 가운데 번호가 없는 곳의 번호를 함께 저장한다(ADR 0148 결정 3, ADR 0156 결정 2).
   *
   * 고른 사업장이 모두 이 계정의 것이 아니면 `RegisteredBusinessForbidden`을 던진다(`pickMyLedgerBusinesses`) — 남의 사업장 id가 있는지 응답으로 새지
   * 않는다.
   */
  async compute(input: NoticeValueRowsInput): Promise<NoticeValueRows> {
    const { auctions, workspaceId } = input;
    const valuable = auctions.filter((auction) => auction.baseAmount !== null && auction.floorRate === LEARNED_PICK_FLOOR_RATE);
    const gated = auctions.filter((auction) => !floorRateExcluded(auction));
    const [valued, access] = await Promise.all([
      this.decideLearnedPick.decideForWorkspace({
        workspaceId,
        month: input.month,
        auctionAttemptIds: valuable.map((auction) => auction.auctionAttemptId),
        withModels: input.includeValueModels,
      }),
      // 이용권을 기초금액과 상관없이 묻는다 — 문이 기초금액 확인보다 앞서야 이용권 없는 계정의 값 유무가 드러나지 않는다(#1246 E5). 하한율이
      // 값을 내는 하한율이 아닌 공고는 이용권과 상관없이 값이 없어 묻지 않는다. 판정 map에 빠진 공고는 받는다고 보지 않는다(fail-closed).
      input.ignoresAccess === true
        ? new Map(gated.map((auction) => [auction.auctionAttemptId, { kind: "granted" as const }]))
        : this.amountAccess.forWorkspace({ workspaceId, auctionAttemptIds: gated.map((auction) => auction.auctionAttemptId) }),
    ]);
    const targets = pickMyLedgerBusinesses(valued.businesses, input.businessIds);
    const accessOf = (auction: NoticeValueAuction) => access.get(auction.auctionAttemptId) ?? { kind: "withheld" as const, reason: "unavailable" as const };
    const rules = new Map(auctions.map((auction) => [auction.auctionAttemptId, ruleOf(auction)]));
    const ruleFor = (auction: NoticeValueAuction) => rules.get(auction.auctionAttemptId) ?? null;
    const values = await this.accountValues.decide({
      workspaceId,
      asOf: input.asOf,
      valued,
      rows: auctions.map((auction) => ({ auction, access: accessOf(auction), rule: ruleFor(auction) })),
      purpose: input.purpose.kind === "open" ? { kind: "open", businessIds: targets.map((business) => business.registeredBusinessId) } : input.purpose,
    });
    const base = auctions.map((auction) => {
      const rule = ruleFor(auction);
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
          cell: noticeCellFor({
            business,
            access: accessOf(auction),
            market: marketForBusiness(valued, business),
            value: values.of(auction.auctionAttemptId, business.registeredBusinessId),
          }),
        })),
      };
    });
    // 첫 품목 까닭은 넣을 공고와 같은 품목 이력 한 번 읽기로 붙인다. 전국 규칙 칸이 없으면 읽지 않는다.
    const cells = await withFirstItems(base, this.itemHistory, input.asOf);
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
      const models = businessValueModelsFor(valued, row.auction, accessOf(row.auction), values)
        .filter((entry) => targets.some((business) => business.registeredBusinessId === entry.registeredBusinessId));
      return { ...record, valueModels: models };
    });
    const ledgerEntries = base.flatMap((row, index) =>
      businessValueLedgerEntries(row.auction, row.rule, shownValues(rows[index], input.shownNational ? row.national : null)));
    return {
      rows,
      businesses: targets.map((business) => ({ registeredBusinessId: business.registeredBusinessId, supplierPartyId: business.supplierPartyId })),
      ledgerEntries,
    };
  }
}

function ruleOf(auction: NoticeValueAuction): BidPositionResult | null {
  if (auction.baseAmount === null) return null;
  return positionBids({
    baseAmount: auction.baseAmount,
    floorRate: auction.floorRate,
    participation: auction.participation,
    deadlineAt: auction.closesAt,
  });
}

/** 장부에 남길 값 칸이다. 사업장 칸의 값과, 응답이 싣는다면 전국 값(계정 줄)이다. 같은 규칙 값은 장부에서 한 줄로 합쳐진다. */
function shownValues(row: NoticeValueRowRecord | undefined, national: NoticeNationalRecord | null): BusinessValueRecord[] {
  const cells = row?.businesses.flatMap((entry) => (entry.cell.kind === "value" ? [entry.cell.value] : [])) ?? [];
  return national !== null && national.kind === "value" ? [...cells, national.record] : cells;
}
