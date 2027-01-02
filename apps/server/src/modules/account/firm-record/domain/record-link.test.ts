import { describe, expect, test } from "bun:test";
import { firmRecordTokenTextSchema } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { randomRecordToken } from "../infrastructure/random-record-token";
import { expiryFrom, isOpen, opensThrough } from "./record-link";

const at = (value: string) => Temporal.Instant.from(value);

describe("투찰 기록 링크가 열려 있는 기간", () => {
  test("만든 날부터 90일째 되는 KST 날이 끝날 때까지 열린다", () => {
    for (const now of ["2027-01-03T15:00:00Z", "2027-01-04T14:59:59Z"]) {
      const link = { token: "a", expiresAt: expiryFrom(at(now)) };
      expect(opensThrough(link)).toBe("2027-04-04" as never);
      expect(link.expiresAt.toString()).toBe("2027-04-04T15:00:00Z");
      expect(isOpen(link, at("2027-04-04T14:59:59.999Z"))).toBe(true);
      expect(isOpen(link, at("2027-04-04T15:00:00Z"))).toBe(false);
    }
  });

  test("새 링크 값은 계약의 꼴이고 만들 때마다 다르다", () => {
    const tokens = Array.from({ length: 200 }, randomRecordToken);
    for (const token of tokens) expect(firmRecordTokenTextSchema.parse(token)).toBe(token);
    expect(new Set(tokens).size).toBe(tokens.length);
  });
});
