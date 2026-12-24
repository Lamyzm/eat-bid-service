/**
 * @module 책임: 넣을 공고 목록 전체에서 사업장 값 칸(`include=business-cells`)과 운영자 둘러보기의 업체 칸(`include=firm-cell`, #963)을
 * 줄마다 모으고, 첫 품목 까닭을 품목 이력 한 번 읽기로 붙이고, 화면에 보인 값만 장부 줄로 내는 조립을 소유한다.
 *
 * 한 칸의 판정(`bid-board-cells.ts`)과 나눈 이유는 바뀌는 까닭이 달라서다. 이쪽은 읽기 횟수·장부·사업장 고르기처럼 목록 단위 규칙이 바뀔 때
 * 바뀐다.
 */
import type { Temporal } from "@eatbid/domain";

import type { BidPositionResult } from "../domain/bid-position-rule";
import { KST_TIME_ZONE } from "../domain/kst-month";
import type { CodeReferenceRecord } from "./auction-reader";
import type { BidDisplayEntry } from "./bid-display-ledger";
import {
  bidBoardCellFor,
  firstItemTargets,
  shownValues,
  withFirstItem,
  type BidBoardBusinessCellRecord,
  type BidBoardCellRecord,
  type FirmCellRecord,
} from "./bid-board-cells";
import type { BidBoardItemHistoryReader } from "./bid-board-item-history-reader";
import type { BusinessAreaRecord } from "./business-area-reader";
import { businessValueFor, businessValueLedgerEntries } from "./decide-business-value";
import { decisionForBusiness, type LearnedPickDecision, type WorkspaceLearnedPick } from "./decide-learned-pick";
import type { OpenAuctionRecord } from "./open-auction-reader";
import type { AccountValues } from "../shared/value-split/application/account-values";

/**
 * 첫 품목을 가르는 지난 투찰 창(달 수)이다. 품목 코드가 빈 달(2025-10~2026-08)이 있어 짧게 잡으면 늘 넣던 품목도 첫 품목으로 보인다 — 창을
 * 넓히고, 품목을 관측한 투찰이 없는 업체는 단정하지 않는다(`isFirstItem`). 넣을 지역을 정하는 창과 같은 12달이다.
 */
const FIRST_ITEM_LOOKBACK_MONTHS = 12;

export interface CellRowInput {
  readonly auction: OpenAuctionRecord;
  readonly rule: BidPositionResult | null;
}

export interface BusinessCellRows {
  /** 입력 줄과 같은 순서다. */
  readonly cells: readonly (readonly BidBoardBusinessCellRecord[])[];
  readonly ledgerEntries: readonly BidDisplayEntry[];
}

/**
 * 줄마다 고른 사업장(등록 순)의 칸이다. 사업장은 값 결정이 읽은 등록 목록을 따른다 — 결정과 칸이 다른 스냅샷의 등록 목록을 보면 방금 빠진
 * 등록에 값을 낸다. 고른 사업장(`businessId`)이 있으면 그 사업장만 칸을 받는다.
 */
export async function businessCellRows(input: {
  readonly rows: readonly CellRowInput[];
  readonly valued: WorkspaceLearnedPick;
  readonly values: AccountValues;
  readonly businesses: readonly BusinessAreaRecord[];
  readonly selectedBusinessIds: readonly bigint[] | null;
  readonly itemHistory: BidBoardItemHistoryReader;
  readonly asOf: Temporal.Instant;
}): Promise<BusinessCellRows> {
  const { valued, selectedBusinessIds } = input;
  const areas = new Map(input.businesses.map((business) => [business.registeredBusinessId, business]));
  const targets = valued.businesses.filter((business) =>
    selectedBusinessIds === null || selectedBusinessIds.includes(business.registeredBusinessId));
  const base = input.rows.map((row) => ({
    auctionAttemptId: row.auction.auctionAttemptId,
    cells: targets.map((business): BidBoardBusinessCellRecord => ({
      registeredBusinessId: business.registeredBusinessId,
      supplierPartyId: business.supplierPartyId,
      cell: bidBoardCellFor({
        auction: row.auction,
        business,
        area: areas.get(business.registeredBusinessId),
        learned: decisionForBusiness(valued, business),
        value: input.values.of(row.auction.auctionAttemptId, business.registeredBusinessId),
      }),
    })),
  }));
  const cells = await withFirstItems(base, input.itemHistory, input.asOf);
  // 장부에는 이 칸이 보인 값만 남긴다. 받지 않는 칸·지역 밖 칸은 값을 계산하지 않아 남을 것이 없다.
  const ledgerEntries = input.rows.flatMap((row, index) =>
    businessValueLedgerEntries(row.auction, row.rule, shownValues(cells[index] ?? [])));
  return { cells, ledgerEntries };
}

/**
 * 운영자 둘러보기(#963)의 업체 칸이다. 고객 사업장 칸과 같은 판정(`bidBoardCellFor` → `businessValueFor`)을 업체 하나에 쓴다 — 둘러보기가 따로
 * 고르면 운영자가 고객이 받지 않은 값을 보고 "한 사업장에 값이 둘"로 오해한다(2026-12-15 해들푸드 K2 88.587% vs B0 89.217%).
 *
 * 금액 배정은 묻지 않고 받는다고 놓는다. 둘러보기는 운영자가 그 업체 눈으로 점검하는 화면이라 배정을 쓰지 않는다(ADR 0071 보완, `browse`).
 * 업체 하나만 보므로 한 계정의 사업장끼리 나눈 값(ADR 0140)은 반영하지 않는다. 지역은 목록을 고른 그 업체의 지역이다. 장부 줄은 내지 않는다 — 요청자 워크스페이스가 받은 값이 아니다.
 */
export async function firmCellRows(input: {
  readonly rows: readonly CellRowInput[];
  readonly supplierPartyId: bigint;
  readonly learned: LearnedPickDecision;
  readonly areas: readonly CodeReferenceRecord[];
  readonly itemHistory: BidBoardItemHistoryReader;
  readonly asOf: Temporal.Instant;
}): Promise<readonly BidBoardCellRecord[]> {
  const business = { supplierPartyId: input.supplierPartyId };
  const base = input.rows.map((row) => ({
    auctionAttemptId: row.auction.auctionAttemptId,
    cells: [{
      supplierPartyId: input.supplierPartyId,
      cell: bidBoardCellFor({
        auction: row.auction,
        business,
        area: { areas: input.areas },
        learned: input.learned,
        value: businessValueFor({
          auction: row.auction,
          business,
          access: row.auction.baseAmount === null ? null : { kind: "granted" },
          learned: input.learned,
          rule: row.rule,
        }),
      }),
    }],
  }));
  const cells = await withFirstItems(base, input.itemHistory, input.asOf);
  return cells.map(([entry]) => entry?.cell ?? { kind: "not-computed" });
}

/** 전국 규칙 칸에 첫 품목 까닭을 붙인다. 전국 규칙 칸이 없으면 품목 이력을 읽지 않는다 — 대부분은 업체 값을 받아 이 읽기가 필요 없다. */
export async function withFirstItems<Entry extends FirmCellRecord>(
  base: readonly { readonly auctionAttemptId: bigint; readonly cells: readonly Entry[] }[],
  itemHistory: BidBoardItemHistoryReader,
  asOf: Temporal.Instant,
): Promise<readonly (readonly Entry[])[]> {
  const wanted = firstItemTargets(base);
  const history = wanted.supplierPartyIds.length === 0 ? null : await itemHistory.read({
    ...wanted,
    openedFrom: asOf.toZonedDateTimeISO(KST_TIME_ZONE).subtract({ months: FIRST_ITEM_LOOKBACK_MONTHS }).toInstant(),
    openedBefore: asOf,
  });
  return base.map((row) =>
    history === null ? row.cells : row.cells.map((entry) => withFirstItem(entry, row.auctionAttemptId, history)));
}
