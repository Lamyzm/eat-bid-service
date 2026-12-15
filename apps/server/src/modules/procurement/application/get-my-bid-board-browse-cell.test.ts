import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal } from "@eatbid/domain";

import type { BidDisplayLedger } from "./bid-display-ledger";
import type { BidBoardCellRecord } from "./bid-board-cells";
import type { BusinessValueRecord } from "./decide-business-value";
import type { MyBidBoardRecord } from "./get-my-bid-board";
import { auction, board, firm, learnedValues, rounds, runWith } from "../../../../fixtures/get-my-bid-board.fixture";

const KIMHAE = 15653n;
const eightyEight = bidRate(canonicalDecimal("88.000", 3));

/** 학습 값(1), 학습 표에 없어 업체 맞춤으로 물러선 값(2), 하한 88%(3), 기초금액 미관측(4)이다. */
const auctions = [
  auction({ auctionAttemptId: 1n }),
  auction({ auctionAttemptId: 2n }),
  auction({ auctionAttemptId: 3n, floorRate: eightyEight }),
  auction({ auctionAttemptId: 4n, baseAmount: null }),
];

function confirmedRows(record: MyBidBoardRecord) {
  if (record.state !== "confirmed") throw new Error("확인된 화면이어야 한다");
  return record.rows;
}

/** 화면이 그리는 값만 맞댄다 — 방법·금액·기초금액 대비 비율, 값이 없으면 그 까닭이다. */
function shownOf(value: BusinessValueRecord | BidBoardCellRecord | undefined | null) {
  if (value === undefined || value === null) return "칸 없음";
  if (value.kind !== "value") return value.kind;
  const record = "value" in value ? value.value : value;
  return {
    method: record.method,
    amount: record.position.amount.amount,
    rate: String(record.position.baseRelativeRate),
    nationalReason: "nationalReason" in value ? value.nationalReason : undefined,
  };
}

function strip(shown: ReturnType<typeof shownOf>) {
  return typeof shown === "string" ? shown : { method: shown.method, amount: shown.amount, rate: shown.rate };
}

describe("운영자 둘러보기 업체 칸이 고객이 받는 값과 같다(#963)", () => {
  test("같은 업체·같은 공고면 둘러보기 업체 칸 = 넣을 공고 사업장 칸 = 확장·상세 값 칸이다 — 학습 값이 있으면 이번 달 맞춤 대신 학습 값이다", async () => {
    const options = {
      auctions,
      learnedValues,
      businessAreas: [{ registeredBusinessId: 101n, source: "past-bids" as const, areas: [{ codeValueId: KIMHAE, code: "15653", scheme: "eat:eligibility-area", label: null }] }],
    };
    const browsed = confirmedRows(await runWith(board({ ...options, firm: firm([KIMHAE]) }), { firm: 101n, firmCell: true }));
    const cells = confirmedRows(await runWith(board(options), { businessCells: true }));
    const values = confirmedRows(await runWith(board(options), { businessValues: true }));

    const browse = browsed.map((row) => shownOf(row.firmCell));
    const customer = cells.map((row) => shownOf(row.businessCells?.find((entry) => entry.registeredBusinessId === 101n)?.cell));
    const extension = values.map((row) => strip(shownOf(row.businessValues?.find((entry) => entry.registeredBusinessId === 101n)?.value)));

    expect(browse).toEqual(customer);
    expect(browse.map(strip)).toEqual(extension);
    expect(browse.map((shown) => typeof shown === "string" ? shown : shown.method)).toEqual([
      "learned",
      "market-pick",
      "not-offered",
      "not-computed",
    ]);
  });

  test("업체 기록이 맞춤 문턱 아래면 둘러보기도 고객 칸과 같이 전국 규칙 1순위와 넣은 기록 N건 까닭을 낸다", async () => {
    const few = rounds.slice(0, 3);
    const options = {
      auctions: [auction({ auctionAttemptId: 2n })],
      market: { findRounds: async () => few },
      businessAreas: [{ registeredBusinessId: 101n, source: "past-bids" as const, areas: [{ codeValueId: KIMHAE, code: "15653", scheme: "eat:eligibility-area", label: null }] }],
    };
    const browsed = confirmedRows(await runWith(board({ ...options, firm: firm([KIMHAE]) }), { firm: 101n, firmCell: true }));
    const cells = confirmedRows(await runWith(board(options), { businessCells: true }));

    const browse = shownOf(browsed[0]!.firmCell);
    expect(browse).toEqual(shownOf(cells[0]!.businessCells?.find((entry) => entry.registeredBusinessId === 101n)?.cell));
    expect(browse).toMatchObject({ method: "national-rule", nationalReason: { kind: "few-bids", bidCount: few.length } });
  });

  test("둘러보기 업체 칸도 화면 장부에 남기지 않고, 요청하지 않으면 칸이 없다", async () => {
    const recorded: unknown[] = [];
    const ledger: BidDisplayLedger = { record: async (input) => { recorded.push(input); } };
    const withCell = confirmedRows(await runWith(board({ auctions, learnedValues, ledger, firm: firm([KIMHAE]) }), { firm: 101n, firmCell: true }));
    const without = confirmedRows(await runWith(board({ auctions, learnedValues, ledger, firm: firm([KIMHAE]) }), { firm: 101n }));

    expect(withCell.every((row) => row.firmCell !== null)).toBe(true);
    expect(without.every((row) => row.firmCell === null)).toBe(true);
    expect(recorded).toHaveLength(0);
  });
});
