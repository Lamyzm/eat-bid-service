import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, canonicalDecimal, krw } from "@eatbid/domain";

import { summaryOf, type NoticeValueCellRecord } from "./notice-value-cells";

const positionOf = (rate: string) => ({
  amount: krw(canonicalDecimal("900000.00", 2)), baseRelativeRate: baseRelativeBidRate(canonicalDecimal(rate, 4)),
});
const nationalCell = (rate: string): NoticeValueCellRecord => ({
  kind: "value", nationalReason: null,
  value: { kind: "value", method: "national-rule", position: positionOf(rate), source: { kind: "assigned", methodVersion: "2026-10-10+split-1", entry: null } },
});

describe("사업장끼리 나눈 전국 규칙 값의 요약", () => {
  test("서로 다른 값은 하나로 줄이지 않고 범위로, 같은 값은 전국 값으로 낸다", () => {
    const none = { kind: "not-computed" } as const;
    expect(summaryOf([nationalCell("89.9100"), nationalCell("89.3250")], none)).toMatchObject({
      kind: "business-range", low: { baseRelativeRate: "89.3250" }, high: { baseRelativeRate: "89.9100" },
    });
    expect(summaryOf([nationalCell("89.3250"), nationalCell("89.3250")], none)).toMatchObject({ kind: "national", position: { baseRelativeRate: "89.3250" } });
  });
});
