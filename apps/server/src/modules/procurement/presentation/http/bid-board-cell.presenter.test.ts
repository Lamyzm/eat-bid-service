import { describe, expect, test } from "bun:test";

import { Temporal } from "@eatbid/domain";
import type { MyNoticeValuesRecord } from "../../notice-board/application/get-my-notice-values";
import { toMyNoticeValuesResponse } from "../../notice-board/presentation/http/notice-values.presenter";
import { businessCellWire } from "./bid-board-cell.presenter";

describe("열지 않은 공고의 값 상태", () => {
  const entry = { registeredBusinessId: 10n, supplierPartyId: null, cell: { kind: "not-opened" as const } };
  const notices: MyNoticeValuesRecord = {
    asOf: Temporal.Instant.from("2026-12-25T00:00:00Z"),
    calculationVersion: "test",
    businesses: [],
    snapshotLineage: null,
    rows: [{ auctionAttemptId: 1n, national: { kind: "not-offered" }, businesses: [entry], summary: { kind: "none", reason: "not-opened" } }],
  };

  test("include=not-opened를 보낸 화면에는 not-opened를 준다", () => {
    expect(businessCellWire(entry, true).cell).toEqual({ state: "not-opened" });
    const [row] = toMyNoticeValuesResponse(notices, true).rows;
    expect(row).toMatchObject({ businesses: [{ cell: { state: "not-opened" } }], summary: { kind: "none", reason: "not-opened" } });
  });

  test("보내지 않은 옛 화면에는 아는 상태인 not-computed를 준다", () => {
    expect(businessCellWire(entry, false).cell).toEqual({ state: "not-computed" });
    const [row] = toMyNoticeValuesResponse(notices, false).rows;
    expect(row).toMatchObject({ businesses: [{ cell: { state: "not-computed" } }], summary: { kind: "none", reason: "not-computed" } });
  });
});
