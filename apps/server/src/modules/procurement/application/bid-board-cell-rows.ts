/**
 * @module 책임: 넣을 공고 목록 전체에서 사업장 값 칸(`include=business-cells`)을 줄마다 모으고, 첫 품목 까닭을 품목 이력 한 번 읽기로 붙이고,
 * 화면에 보인 값만 장부 줄로 내는 조립을 소유한다.
 *
 * 한 칸의 판정(`bid-board-cells.ts`)과 나눈 이유는 바뀌는 까닭이 달라서다. 이쪽은 읽기 횟수·장부·사업장 고르기처럼 목록 단위 규칙이 바뀔 때
 * 바뀐다.
 */
import type { Temporal } from "@eatbid/domain";

import type { AuctionAmountAccess } from "../../entitlement/application/auction-amount-access";
import type { BidPositionResult } from "../domain/bid-position-rule";
import { KST_TIME_ZONE } from "../domain/kst-month";
import type { BidDisplayEntry } from "./bid-display-ledger";
import { bidBoardCellFor, firstItemTargets, shownValues, withFirstItem, type BidBoardBusinessCellRecord } from "./bid-board-cells";
import type { BidBoardItemHistoryReader } from "./bid-board-item-history-reader";
import type { BusinessAreaRecord } from "./business-area-reader";
import { businessValueLedgerEntries } from "./decide-business-value";
import { decisionForBusiness, type WorkspaceLearnedPick } from "./decide-learned-pick";
import type { OpenAuctionRecord } from "./open-auction-reader";

/**
 * 첫 품목을 가르는 지난 투찰 창(달 수)이다. 품목 코드가 빈 달(2025-10~2026-08)이 있어 짧게 잡으면 늘 넣던 품목도 첫 품목으로 보인다 — 창을
 * 넓히고, 품목을 관측한 투찰이 없는 업체는 단정하지 않는다(`isFirstItem`). 넣을 지역을 정하는 창과 같은 12달이다.
 */
const FIRST_ITEM_LOOKBACK_MONTHS = 12;

export interface CellRowInput {
  readonly auction: OpenAuctionRecord;
  readonly access: AuctionAmountAccess | null;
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
        access: row.access,
        learned: decisionForBusiness(valued, business),
        rule: row.rule,
      }),
    })),
  }));
  const wanted = firstItemTargets(base);
  // 전국 규칙 칸이 없으면 품목 이력을 읽지 않는다. 대부분의 계정은 업체 값을 받아 이 읽기가 필요 없다.
  const history = wanted.supplierPartyIds.length === 0 ? null : await input.itemHistory.read({
    ...wanted,
    openedFrom: input.asOf.toZonedDateTimeISO(KST_TIME_ZONE).subtract({ months: FIRST_ITEM_LOOKBACK_MONTHS }).toInstant(),
    openedBefore: input.asOf,
  });
  const cells = base.map((row) =>
    history === null ? row.cells : row.cells.map((entry) => withFirstItem(entry, row.auctionAttemptId, history)));
  // 장부에는 이 칸이 보인 값만 남긴다. 받지 않는 칸·지역 밖 칸은 값을 계산하지 않아 남을 것이 없다.
  const ledgerEntries = input.rows.flatMap((row, index) =>
    businessValueLedgerEntries(row.auction, row.rule, shownValues(cells[index] ?? [])));
  return { cells, ledgerEntries };
}
