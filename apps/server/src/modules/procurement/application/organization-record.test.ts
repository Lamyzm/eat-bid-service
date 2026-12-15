import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { kstMonth } from "../domain/kst-month";
import type { AuctionLedgerRowRecord } from "./auction-ledger-row";
import type { AuctionLedgerRecord } from "./get-auction-ledger";
import { countOrganizationRecord } from "./organization-record";

/** 셈이 읽는 칸(공고·사업장·내 투찰)만 채운 장부 줄이다. */
function row(auctionAttemptId: bigint, registeredBusinessId: bigint, own: { won: boolean } | null): AuctionLedgerRowRecord {
  return {
    auctionAttemptId,
    registeredBusinessId,
    own: own === null ? null : { value: null, belowFloor: null, won: own.won },
  } as unknown as AuctionLedgerRowRecord;
}

const ledger = (rows: readonly AuctionLedgerRowRecord[]): AuctionLedgerRecord => ({
  asOf: Temporal.Instant.from("2026-12-15T03:00:00Z"),
  calculationVersion: "auction-ledger-4",
  window: { fromMonth: kstMonth("2026-01"), throughMonth: kstMonth("2026-12") },
  roundSummaryBuildId: 40n,
  learnedValueBuild: null,
  businesses: [
    { registeredBusinessId: 101n, linked: true },
    { registeredBusinessId: 102n, linked: true },
    { registeredBusinessId: 103n, linked: false },
  ],
  rows,
});

describe("학교 상세 내 성적 셈(#933)", () => {
  test("사업장마다 넣은 공고와 그중 낙찰을 세고, 안 넣은 줄은 세지 않는다", () => {
    const record = countOrganizationRecord(ledger([
      row(1n, 101n, { won: true }),
      row(2n, 101n, { won: false }),
      row(3n, 101n, null),
      row(1n, 102n, null),
      row(2n, 102n, { won: false }),
    ]));
    expect(record.businesses).toEqual([
      { registeredBusinessId: 101n, linked: true, enteredCount: 2, wonCount: 1 },
      { registeredBusinessId: 102n, linked: true, enteredCount: 1, wonCount: 0 },
      { registeredBusinessId: 103n, linked: false, enteredCount: 0, wonCount: 0 },
    ]);
  });

  test("합계는 공고 수라 두 사업장이 같은 공고에 넣었으면 한 번만 센다", () => {
    const record = countOrganizationRecord(ledger([
      row(1n, 101n, { won: true }),
      row(1n, 102n, { won: false }),
      row(2n, 102n, { won: false }),
    ]));
    expect(record.totals).toEqual({ enteredCount: 2, wonCount: 1 });
  });

  test("근거(창·계산 판·회차 요약 build)는 장부 그대로다", () => {
    const record = countOrganizationRecord(ledger([]));
    expect(record.window).toEqual({ fromMonth: kstMonth("2026-01"), throughMonth: kstMonth("2026-12") });
    expect([record.calculationVersion, record.roundSummaryBuildId]).toEqual(["auction-ledger-4", 40n]);
  });
});
