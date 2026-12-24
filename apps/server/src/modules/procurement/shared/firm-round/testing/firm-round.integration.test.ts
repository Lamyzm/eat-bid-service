// docker PostgreSQL이 필요한 통합 시험이다. 업체 회차를 build와 core 두 곳에서 읽어도(ADR 0141) 한 공고는 한 번만 나오고, core에서 읽은 줄이 다음 build가 만들 줄과
// 모든 열에서 같은지는 여기서만 확인할 수 있다. build는 dataplane 빌더의 SQL 사본으로 채운다.
import { describe, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";

import { awardedRound, COLLECTIONS, EVENING_AT, openRound } from "../../../../../../fixtures/collected-day.fixture";
import {
  buildFirmRounds, collect, ITEMS, MY_PARTY, OTHER_PARTY, OTHER_PURCHASER, PURCHASER, seedCollectedIdentities, type Collection,
} from "../../../../../../fixtures/collected-rounds.fixture";
import { disposableDatabase, type TestSql } from "../../../../../../fixtures/disposable-database.fixture";
import { firmRoundRelation } from "../infrastructure/drizzle/firm-round-relation";
import { readFirmRoundBasis } from "../infrastructure/drizzle/firm-round-source-reader";

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "1359-firm-round",
  migrationApplyCount: 1,
  seed: async () => undefined,
});

type Row = Readonly<Record<string, unknown>> & { readonly supplier_party_id: string; readonly auction_attempt_id: string; readonly result: string };

const byParty = (left: Row, right: Row) =>
  Number(left.supplier_party_id) - Number(right.supplier_party_id) || Number(left.auction_attempt_id) - Number(right.auction_attempt_id);

/** 배포 권한 파일이 준 권한만으로 업체 둘과 구매기관 둘의 줄을 읽는다. 업체 쪽에서 읽은 줄과 구매기관 쪽에서 읽은 줄은 모두 같아야 한다. */
async function firmRows(api: TestSql): Promise<Readonly<Record<"mine" | "other", ReadonlyMap<string, Row>>>> {
  const database = drizzle({ client: api });
  const basis = await readFirmRoundBasis(database);
  if (basis === null) throw new Error("업체 회차의 활성 build가 없다");
  const relation = firmRoundRelation(basis.source);
  const read = async (from: ReturnType<typeof relation.ofFirm>) =>
    [...await database.execute<Row>(sql`select entry.* from ${from} entry order by entry.supplier_party_id, entry.auction_attempt_id`)];
  const ofFirm = (party: number) => read(relation.ofFirm(sql`${party}::bigint`));
  const ofSchool = async (organization: number) => {
    const rows = await read(relation.ofOrganization(sql`${organization}::bigint`));
    expect(rows.every((row) => row.organization_id === organization.toString())).toBe(true);
    return rows;
  };
  const [mine, other] = [await ofFirm(MY_PARTY), await ofFirm(OTHER_PARTY)];
  expect([...mine, ...other]).toEqual([...await ofSchool(PURCHASER), ...await ofSchool(OTHER_PURCHASER)].sort(byParty));
  const byAttempt = (rows: readonly Row[]) => {
    const map = new Map(rows.map((row) => [row.auction_attempt_id, row]));
    expect(map.size).toBe(rows.length);
    return map;
  };
  return { mine: byAttempt(mine), other: byAttempt(other) };
}

const attempts = (rows: ReadonlyMap<string, Row>) => [...rows.keys()].join(" ");
const without = (rows: ReadonlyMap<string, Row>, attempt: string) => [...rows.values()].filter((row) => row.auction_attempt_id !== attempt);
const mineBid = (rate: string, rank: number | null) => ({ party: MY_PARTY, rate, rank });
const otherBid = { party: OTHER_PARTY, rate: "90.123", rank: 1 };

/**
 * 명단의 꼴과 결과의 다섯 갈래, 싣는 기간의 경계다. 새벽 대조가 처음 실었다.
 * - 120 내 업체가 세 번 넣었고 순위가 가장 앞선 것이 대표다. 121 순위 없는 투찰이 낙찰돼 그것이 대표다.
 * - 122 하한 아래. 123 하한율을 적지 않은 공고. 124 예정가격을 관측하지 못한 공고.
 * - 125 품목 하나, 126 품목 둘. 127 다른 학교의 공고.
 * - 128 싣는 기간 24달의 첫날(KST), 129 그 전날. 130 낙찰률이 비상식적으로 크다.
 */
const ROSTERS: Collection = {
  mode: "daily-reconcile", endedAt: "2026-12-14T21:35:00Z", progressedAt: "2026-12-14T21:36:00Z",
  rounds: [
    awardedRound(120, 2, OTHER_PARTY, { roster: [mineBid("91.111", 3), otherBid, mineBid("90.222", 2), mineBid("90.333", null)] }),
    awardedRound(121, 2, MY_PARTY, { roster: [mineBid("91.000", 1), mineBid("90.500", null), otherBid], award: { party: MY_PARTY, rate: "90.500", ordinal: 1 } }),
    awardedRound(122, 2, OTHER_PARTY, { roster: [mineBid("89.500", 2), otherBid] }),
    awardedRound(123, 2, OTHER_PARTY, { floor: null }),
    awardedRound(124, 2, OTHER_PARTY, { planned: null }),
    awardedRound(125, 2, OTHER_PARTY, { items: [ITEMS[0]] }),
    awardedRound(126, 2, OTHER_PARTY, { items: ITEMS }),
    awardedRound(127, 2, OTHER_PARTY, { purchaser: OTHER_PURCHASER }),
    awardedRound(128, 2, OTHER_PARTY, { openedAt: "2024-12-16T02:00:00Z", announcedAt: "2024-12-10T00:00:00Z" }),
    awardedRound(129, 2, OTHER_PARTY, { openedAt: "2024-12-15T02:00:00Z", announcedAt: "2024-12-10T00:00:00Z" }),
    awardedRound(130, 2, OTHER_PARTY, { award: { party: OTHER_PARTY, rate: "100000000000.000" } }),
  ],
};

/** 낮에 나온 결과(101, 104)까지 든 업체 회차 build다. 14:30(KST)에 core를 읽었다. */
const buildAfternoon = (owner: TestSql) => buildFirmRounds(owner, { readAt: "2026-12-14T05:30:00Z", activatedAt: "2026-12-14T05:44:00Z" });

describe("업체 회차와 그 뒤 수집을 합친 읽기(PostgreSQL)", () => {
  test("build 뒤에 수집한 공고를 core에서 한 번만 읽고, 그 줄은 다음 build가 만들 줄과 모든 열에서 같다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedCollectedIdentities(owner);
      await collect(owner, COLLECTIONS.noon);
      await collect(owner, COLLECTIONS.afternoon);
      await buildAfternoon(owner);
      expect(attempts((await firmRows(api)).mine)).toBe("101 104");

      await collect(owner, COLLECTIONS.margin);
      await collect(owner, COLLECTIONS.evening);
      await collect(owner, COLLECTIONS.replay);
      const evening = await firmRows(api);
      const basis = await readFirmRoundBasis(drizzle({ client: api }));
      expect([basis?.source.publicationsAfterBuild, basis?.source.resultsThrough?.toString()]).toEqual([2, EVENING_AT]);
      // 유찰(103, 108)과 취소(111)는 명단이 없고, 45일 넘게 뒤에 개찰한 110은 build도 싣지 않는다. 재처리가 실은 107은 다음 build가 낸다.
      expect(attempts(evening.mine)).toBe("101 102 104 106 113 114 115 116");
      expect(["102", "106", "116"].map((attempt) => evening.mine.get(attempt)?.result)).toEqual(["awarded", "above-floor", "not-awarded"]);
      // 예정가격이 단가인 회차는 기초금액 대비로 옮기지 않는다.
      expect([evening.mine.get("102")?.awarded_bid_rate, evening.mine.get("115")?.bid_base_rate]).toEqual(["89.6724", null]);

      await collect(owner, COLLECTIONS.dawn);
      await collect(owner, ROSTERS);
      // 낮 build에 명단이 있던 공고가 취소로 바뀌면 그 줄도 사라진다.
      const cancelled: Collection = {
        mode: "daily-reconcile", endedAt: "2026-12-14T21:40:00Z", progressedAt: "2026-12-14T21:41:00Z", rounds: [{ ...openRound(101), revision: 3101, status: "공고취소" }],
      };
      await collect(owner, cancelled);
      const dawn = await firmRows(api);
      expect([dawn.mine.has("101"), dawn.mine.get("104")?.result, dawn.other.get("104")?.result]).toEqual([false, "above-floor", "awarded"]);
      const mine = (attempt: string, ...columns: readonly string[]) => columns.map((column) => dawn.mine.get(attempt)?.[column]);
      expect(mine("120", "roster_size", "submission_count", "bid_base_rate", "result")).toEqual([2, 3, "89.7709", "above-floor"]);
      expect(mine("121", "submission_count", "bid_base_rate", "result")).toEqual([2, "90.0475", "awarded"]);
      expect(["122", "123", "124"].map((attempt) => dawn.mine.get(attempt)?.result)).toEqual(["below-floor", "unknown", "unknown"]);
      expect(["125", "126"].map((attempt) => dawn.mine.get(attempt)?.item_class_code_value_id)).toEqual([ITEMS[0].toString(), null]);
      expect([dawn.mine.get("127")?.organization_id, dawn.mine.has("128"), dawn.mine.has("129")]).toEqual([OTHER_PURCHASER.toString(), true, false]);
      expect(mine("130", "awarded_bid_rate", "result")).toEqual([null, "above-floor"]);

      await buildFirmRounds(owner, { readAt: "2026-12-15T12:36:00Z", activatedAt: "2026-12-15T12:50:00Z" });
      const settled = await readFirmRoundBasis(drizzle({ client: api }));
      expect([settled?.source.collected, settled?.source.publicationsAfterBuild]).toEqual([null, 0]);
      const rebuilt = await firmRows(api);
      expect(without(rebuilt.mine, "107")).toEqual([...dawn.mine.values()]);
      expect(without(rebuilt.other, "107")).toEqual([...dawn.other.values()]);
      expect(rebuilt.mine.get("107")?.result).toBe("awarded");

      // 결과까지 build에 든 106에 더 이른 관측이 늦게 발행됐다. 그 개정본에는 명단이 없고 개찰도 사흘 늦게 적혀 있다. 최신은 관측 번호로 고르므로 줄은 그대로여야 한다.
      await collect(owner, {
        mode: "daily-reconcile", endedAt: "2026-12-15T21:30:00Z", progressedAt: "2026-12-15T21:31:00Z", rounds: [{ ...openRound(106), revision: 4106, observation: 906 }],
      });
      const late = await firmRows(api);
      expect((await readFirmRoundBasis(drizzle({ client: api })))?.source.collected?.auctionAttemptIds).toBe("{106}");
      expect([[...late.mine.values()], [...late.other.values()]]).toEqual([[...rebuilt.mine.values()], [...rebuilt.other.values()]]);
    });
  }, 240_000);

  test("시험이 띄운 컨테이너를 남기지 않는다", async () => {
    await expectOwnedContainersCleanedUp();
  });
});
