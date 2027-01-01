import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { ListOrganizationRounds, type ListOrganizationRoundsInput } from "./list-organization-rounds";
import type { OrganizationRoundsQuery } from "./organization-round-reader";

/** 지금은 2026-12-15 12:00 KST다. */
const NOW = Temporal.Instant.from("2026-12-15T03:00:00Z");
/** 명단을 공개한 회차의 끝이다(지금 - 20분). */
const PUBLISHED = "2026-12-15T02:40:00Z";

async function askedOf(overrides: Partial<ListOrganizationRoundsInput>): Promise<OrganizationRoundsQuery> {
  const asked: OrganizationRoundsQuery[] = [];
  const rounds = new ListOrganizationRounds({
    readRounds: async (query) => {
      asked.push(query);
      return { rounds: [], sampleCount: 0, itemCounts: new Map(), itemUnobserved: 0, lineage: null, basis: null };
    },
  }, fixedClock(NOW));
  await Effect.runPromise(rounds.execute({
    organizationId: 41n, months: 24, itemFilter: { kind: "all" }, floorRate: null, before: null, around: null, pointsLimit: 12, ...overrides,
  }));
  return asked[0]!;
}

const windowOf = async (overrides: Partial<ListOrganizationRoundsInput>) => {
  const { openedFrom, openedBefore } = await askedOf(overrides);
  return [openedFrom.toString(), openedBefore.toString()];
};

describe("학교 지난 회차의 기간(#1610)", () => {
  test("시각을 주지 않으면 이번 달까지 24달이고 끝은 명단을 공개한 시각이다", async () => {
    expect(await windowOf({})).toEqual(["2024-12-31T15:00:00Z", PUBLISHED]);
  });

  test("오래된 시각을 주면 그 달의 앞 12달과 뒤 11달을 읽는다", async () => {
    const around = Temporal.Instant.from("2023-05-10T02:00:00Z");
    expect(await windowOf({ around })).toEqual(["2022-04-30T15:00:00Z", "2024-04-30T15:00:00Z"]);
    expect(await windowOf({ around, months: 12 })).toEqual(["2022-10-31T15:00:00Z", "2023-10-31T15:00:00Z"]);
    expect((await askedOf({ around })).around).toEqual(around);
  });

  test("최근이거나 아직 오지 않은 시각이면 기간이 이번 달을 넘지 않고 길이도 줄지 않는다", async () => {
    const plain = await windowOf({});
    // 이번 달까지 11달이 남은 달이 경계다. 그보다 한 달 앞이면 끝도 한 달 앞이다.
    expect(await windowOf({ around: Temporal.Instant.from("2026-01-01T00:00:00Z") })).toEqual(plain);
    expect(await windowOf({ around: Temporal.Instant.from("2027-03-02T02:00:00Z") })).toEqual(plain);
    expect(await windowOf({ around: Temporal.Instant.from("2025-12-31T14:59:59Z") })).toEqual(["2024-11-30T15:00:00Z", "2026-11-30T15:00:00Z"]);
  });
});
