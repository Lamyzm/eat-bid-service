import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { rosterPublished } from "./roster-publication";

const at = (text: string) => Temporal.Instant.from(text);
const 개찰예정 = at("2026-02-24T01:00:00Z");

describe("명단 공개 경계", () => {
  test("개찰 예정 시각에서 20분이 지나야 공개한다", () => {
    expect(rosterPublished(개찰예정, at("2026-02-24T00:59:59Z"))).toBe(false);
    expect(rosterPublished(개찰예정, at("2026-02-24T01:19:59.999Z"))).toBe(false);
    expect(rosterPublished(개찰예정, at("2026-02-24T01:20:00Z"))).toBe(true);
  });

  test("개찰 예정 시각을 모르면 공개 전으로 본다", () => {
    expect(rosterPublished(null, at("2030-01-01T00:00:00Z"))).toBe(false);
  });
});
