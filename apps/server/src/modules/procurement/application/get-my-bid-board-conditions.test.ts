import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal } from "@eatbid/domain";
import { EffectRunner } from "../../../platform/effect/effect-runner";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import { BidBoardBusinessNotOwned, NO_BID_BOARD_CONDITIONS, type BidBoardConditions } from "./bid-board-scope";
import type { BidBoardItemHistoryQuery } from "./bid-board-item-history-reader";
import type { BidDisplayLedger } from "./bid-display-ledger";
import type { BusinessAreaRecord } from "./business-area-reader";
import type { GetMyBidBoard, MyBidBoardRecord } from "./get-my-bid-board";
import type { OpenAuctionQuery } from "./open-auction-reader";
import { BidBoardCursorNotFound } from "./open-board-listing";
import { amountAccessGate } from "../../../../fixtures/amount-access.fixture";
import { area, auction, board, learnedValues, linked, principal, rounds } from "../../../../fixtures/get-my-bid-board.fixture";

const KIMHAE = 15653n;
const YANGSAN = 15660n;
const BUSAN = 15600n;

const areasOf = (registeredBusinessId: bigint, ...codeValueIds: bigint[]): BusinessAreaRecord => ({
  registeredBusinessId,
  source: codeValueIds.length === 0 ? "unset" : "past-bids",
  areas: codeValueIds.map((id) => area(id, `지역 ${id}`)),
});

/** 101은 김해·양산, 102는 부산을 넣는다. */
const twoBusinessAreas = [areasOf(101n, KIMHAE, YANGSAN), areasOf(102n, BUSAN)];

const unlinked = (registeredBusinessId: bigint): RegisteredBusinessRecord => ({
  ...linked(registeredBusinessId),
  supplier: { kind: "unobserved" },
});

function byBusiness(
  subject: GetMyBidBoard,
  options: {
    readonly conditions?: Partial<BidBoardConditions>;
    readonly rereadIds?: readonly bigint[];
    readonly page?: { readonly cursor: bigint | null };
    readonly cells?: boolean;
  } = {},
): Promise<MyBidBoardRecord> {
  return new EffectRunner().run(subject.execute({
    principal,
    conditions: { ...NO_BID_BOARD_CONDITIONS, ...options.conditions },
    includeMorningHabit: false,
    includeLearnedPick: false,
    includeAmountAccess: false,
    firm: null,
    areaBasis: "business",
    includeBusinessValues: false,
    rereadIds: options.rereadIds ?? null,
    page: options.page ?? null,
    includeBusinessCells: options.cells ?? false,
    includeFirmCell: false,
  }));
}

function confirmedRows(record: MyBidBoardRecord) {
  if (record.state !== "confirmed") throw new Error("사업장 지역이 있어야 한다");
  return record;
}

/** 칸을 사람이 읽는 짧은 꼴로 편다 — 값이면 방법과 까닭, 아니면 갈래 이름이다. */
function cellsOf(record: MyBidBoardRecord) {
  return confirmedRows(record).rows.map((row) => row.businessCells?.map((entry) => {
    const { cell } = entry;
    if (cell.kind !== "value") return [entry.registeredBusinessId, cell.kind];
    const reason = cell.nationalReason === null ? null
      : cell.nationalReason.kind === "few-bids" ? `few-bids:${cell.nationalReason.bidCount}` : cell.nationalReason.kind;
    return [entry.registeredBusinessId, cell.value.method, reason];
  }));
}

describe("넣을 공고 조건 — 사업장·지역 범위(#919)", () => {
  test("남의 사업장 id를 고르면 목록을 읽기 전에 거절한다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const subject = board({ auctions: [auction({ auctionAttemptId: 1n })], businessAreas: twoBusinessAreas, asked });
    await expect(byBusiness(subject, { conditions: { businessIds: [101n, 999n] } })).rejects.toBeInstanceOf(BidBoardBusinessNotOwned);
    expect(asked).toEqual([]);
  });

  test("사업장을 고르면 그 사업장의 지역만 묻고, 지역을 고르면 그 교집합만 묻는다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const subject = board({ auctions: [], businessAreas: twoBusinessAreas, asked });
    await byBusiness(subject);
    await byBusiness(subject, { conditions: { businessIds: [101n] } });
    await byBusiness(subject, { conditions: { businessIds: [101n], eligibilityAreaIds: [YANGSAN, BUSAN] } });
    expect(asked.map((query) => [...(query.eligibilityAreaCodeValueIds ?? [])].sort())).toEqual([
      [BUSAN, KIMHAE, YANGSAN].sort(),
      [KIMHAE, YANGSAN].sort(),
      // 부산은 고른 사업장(101)의 지역이 아니라 빠진다.
      [YANGSAN],
    ]);
  });

  test("검색어·마감 창·다시 읽을 id를 목록 조회에 그대로 넘긴다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const subject = board({ auctions: [], businessAreas: twoBusinessAreas, asked });
    await byBusiness(subject, { conditions: { searchText: "주촌", due: "3d" }, rereadIds: [7n, 8n] });
    const [query] = asked;
    expect([query?.auctionAttemptIds, query?.searchText]).toEqual([[7n, 8n], "주촌"]);
    // 3일 창은 30일 창보다 앞에서 닫힌다.
    const thirty: OpenAuctionQuery[] = [];
    await byBusiness(board({ auctions: [], businessAreas: twoBusinessAreas, asked: thirty }));
    expect(query!.closesWithinHours!).toBeLessThan(thirty[0]!.closesWithinHours!);
  });
});

describe("넣을 공고 쪽 읽기(page=deadline-groups)", () => {
  test("쪽 모드는 한 쪽만 읽고 다음 cursor와 장부 시각을 낸다", async () => {
    const asked: OpenAuctionQuery[] = [];
    const subject = board({
      pages: [[auction({ auctionAttemptId: 1n })], [auction({ auctionAttemptId: 2n })]],
      businessAreas: twoBusinessAreas,
      asked,
    });
    const record = confirmedRows(await byBusiness(subject, { page: { cursor: null } }));
    expect(record.rows.map((row) => row.auction.auctionAttemptId)).toEqual([1n]);
    expect(record.page?.nextCursor).toBe(1n);
    expect(record.page?.valueLedgerAt.toString()).toBe(record.asOf.toString());
    expect(asked.map((query) => query.limit)).toEqual([100]);
  });

  test("쪽 사이에 목록이 바뀌어 cursor가 사라지면 잘린 목록을 내지 않고 실패한다", async () => {
    const subject = board({ auctions: [], goneCursor: 5n, businessAreas: twoBusinessAreas });
    await expect(byBusiness(subject, { page: { cursor: 5n } })).rejects.toBeInstanceOf(BidBoardCursorNotFound);
  });

  test("쪽 모드가 아니면 쪽 정보를 싣지 않는다", async () => {
    const record = confirmedRows(await byBusiness(board({ auctions: [], businessAreas: twoBusinessAreas })));
    expect(record.page).toBeNull();
  });
});

describe("넣을 공고 사업장 칸의 갈래(include=business-cells, #502·#505)", () => {
  const eightyEight = bidRate(canonicalDecimal("88.000", 3));

  test("자리 밖 공고는 모든 칸이 지역 밖이고, 자리 안 공고는 사업장이 전에 넣은 지역과 상관없이 값을 받는다", async () => {
    const record = await byBusiness(board({
      auctions: [
        auction({ auctionAttemptId: 1n, eligibilityAreas: [area(KIMHAE, "김해")] }),
        auction({ auctionAttemptId: 4n, eligibilityAreas: [area(YANGSAN, "양산")], baseAmount: null }),
      ],
      learnedValues,
      // 102는 지역이 정해지지 않았고 101은 김해에만 넣었다.
      businessAreas: [areasOf(101n, KIMHAE), areasOf(102n)],
      access: amountAccessGate({ withheld: new Map([[4n, "out-of-seat"]]) }),
    }), { cells: true });
    expect(cellsOf(record)).toEqual([
      [[101n, "learned", null], [102n, "learned", null]],
      // 기초금액이 아직 없어도 기다리면 오는 값이 아니다.
      [[101n, "out-of-area"], [102n, "out-of-area"]],
    ]);
  });

  test("학습 값은 까닭이 없고, 하한 88% 공고는 값을 드리지 않는다", async () => {
    const record = await byBusiness(board({
      auctions: [auction({ auctionAttemptId: 1n }), auction({ auctionAttemptId: 2n, floorRate: eightyEight })],
      learnedValues,
      businessAreas: [areasOf(101n, KIMHAE), areasOf(102n, KIMHAE)],
    }), { cells: true });
    expect(cellsOf(record)).toEqual([
      [[101n, "learned", null], [102n, "learned", null]],
      [[101n, "not-offered"], [102n, "not-offered"]],
    ]);
  });

  test("업체로 이어지지 않은 번호는 넣은 기록 0건, 문턱 아래 업체는 그 회차 수로 전국 값을 받는다", async () => {
    const few = rounds.slice(0, 5);
    const record = await byBusiness(board({
      auctions: [auction({ auctionAttemptId: 1n })],
      businesses: [linked(101n), unlinked(102n)],
      market: { findRounds: async () => few },
      businessAreas: [areasOf(101n, KIMHAE), areasOf(102n, KIMHAE)],
    }), { cells: true });
    expect(cellsOf(record)).toEqual([[[101n, "national-rule", `few-bids:${few.length}`], [102n, "national-rule", "few-bids:0"]]]);
  });

  test("품목을 관측한 투찰이 있는 업체가 처음 보는 품목이면 이 품목 첫 공고가 넣은 기록 N건보다 앞선다", async () => {
    const itemHistoryAsked: BidBoardItemHistoryQuery[] = [];
    const record = await byBusiness(board({
      auctions: [auction({ auctionAttemptId: 1n }), auction({ auctionAttemptId: 2n })],
      businesses: [linked(101n)],
      market: { findRounds: async () => rounds.slice(0, 5) },
      businessAreas: [areasOf(101n, KIMHAE)],
      itemHistory: {
        auctionItems: new Map([[1n, new Set([500n])], [2n, new Set([600n])]]),
        supplierItems: new Map([[101n, new Set([600n])]]),
      },
      itemHistoryAsked,
    }), { cells: true });
    expect(cellsOf(record)).toEqual([[[101n, "national-rule", "first-item"]], [[101n, "national-rule", "few-bids:5"]]]);
    // 품목 이력은 목록 한 번에 한 번만 읽는다.
    expect(itemHistoryAsked.map((query) => [query.supplierPartyIds, query.auctionAttemptIds])).toEqual([[[101n], [1n, 2n]]]);
  });

  test("업체 값을 받는 계정은 품목 이력을 읽지 않는다", async () => {
    const itemHistoryAsked: BidBoardItemHistoryQuery[] = [];
    await byBusiness(board({
      auctions: [auction({ auctionAttemptId: 1n })],
      learnedValues,
      businessAreas: [areasOf(101n, KIMHAE), areasOf(102n, KIMHAE)],
      itemHistoryAsked,
    }), { cells: true });
    expect(itemHistoryAsked).toEqual([]);
  });

  test("고른 사업장만 칸을 받고, 다시 읽은 줄의 보인 값만 장부에 남는다", async () => {
    const recorded: Parameters<BidDisplayLedger["record"]>[0][] = [];
    const ledger: BidDisplayLedger = { record: async (input) => { recorded.push(input); } };
    const record = await byBusiness(board({
      auctions: [auction({ auctionAttemptId: 1n })],
      learnedValues,
      ledger,
      businessAreas: [areasOf(101n, KIMHAE), areasOf(102n, KIMHAE)],
    }), { cells: true, conditions: { businessIds: [102n] }, rereadIds: [1n] });
    expect(cellsOf(record)).toEqual([[[102n, "learned", null]]]);
    expect(recorded.flatMap((input) => input.entries).map((entry) => [entry.auctionAttemptId, entry.method, entry.supplierPartyId]))
      .toEqual([[1n, "learned", 102n]]);
  });

  test("요청하지 않으면 줄에 사업장 칸이 없다", async () => {
    const record = await byBusiness(board({ auctions: [auction({ auctionAttemptId: 1n })], businessAreas: twoBusinessAreas }));
    expect(confirmedRows(record).rows.map((row) => row.businessCells)).toEqual([null]);
  });
});
