// docker PostgreSQL이 필요한 통합 테스트이며 `organization-attempts.fixture.ts`의 build 501과 분석 코호트 표본을 쓴다. 읽어 낸 품목(ADR 0138)을 켠 분석
// 조건이 이력의 줄과 품목 선택지의 건수에서 같은 회차를 가리키는지를 실제 질의로 본다. 한쪽만 읽기 표를 보면 "이걸 누르면 몇 건"이 어긋난다.
import { expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import type { AnalysisHistoryQuery } from "../../application/analysis-history-reader";
import type { AnalysisItemFilter } from "../../application/analysis-time-series-reader";
import { kstDayAfter, kstDayStart, kstDate } from "../../domain/kst-day";
import { organizationId } from "../../domain/organization-id";
import { DrizzleAnalysisHistoryReader } from "../../infrastructure/drizzle/drizzle-analysis-history-reader";
import { DrizzleAnalysisOptionReader } from "../infrastructure/drizzle/drizzle-analysis-option-reader";
import { analysisExtraSeed } from "../../../../../fixtures/analysis-cohort.fixture";
import { withSeededDatabase } from "../../../../../fixtures/organization-attempts.fixture";

const history = {
  targetOrganizationId: organizationId(41n),
  excludeAttemptId: null,
  from: kstDayStart(kstDate("2026-08-01")),
  before: kstDayAfter(kstDate("2026-09-30")),
  dateBasis: "opened",
  floorRateMilli: 90_000n,
  awardMethodCodeValueId: 31n,
  listCountMin: null,
  listCountMax: null,
  itemFilter: { kind: "all" },
  overlayOrganizationIds: [],
  comparisonScope: { kind: "national" },
  rateBasis: "assessment",
  baseAmountRange: null,
  population: "comparison",
  buildId: 501n,
  cursorAttemptId: null,
  limit: 50,
} as const satisfies AnalysisHistoryQuery;

/** 0건인 품목은 뺀 건수다. */
type ItemCounts = Readonly<{ atoms: [item: string, count: number][]; unknown: number; total: number }>;

/** 203~205는 eaT 품목이 없는 회차다. 203은 제목에서 육류를, 204는 농산물을 읽었고 205는 읽지 못했다. */
const readingSeed = `
  insert into mart.org_round_summary_item_reading
    (build_id, auction_attempt_id, item_code_value_id, source, certainty, word, words_version)
  values (501, 203, 7, 'title', 'named', '축산물', 'item-words-1'),
         (501, 204, 9, 'title', 'named', '농산물', 'item-words-1');
`;

test("읽어 낸 품목을 켜면 분석 조건·품목 선택지·이력 줄이 같은 회차를 세고, 끄면 옛 답과 같다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const database = drizzle({ client });
    const rows = new DrizzleAnalysisHistoryReader(database);
    const options = new DrizzleAnalysisOptionReader(database);
    const read = async (itemFilter: AnalysisItemFilter) => {
      const page = await rows.readPage({ ...history, itemFilter });
      if (page.kind !== "page") throw new Error("page여야 한다");
      return { ids: page.rows.map((row) => row.attemptId).toSorted(), rows: page.rows, total: page.totalCount };
    };
    const itemCounts = async (itemFilter: AnalysisItemFilter): Promise<ItemCounts> => {
      const found = await options.readItemOptions({ ...history, itemFilter });
      return {
        atoms: found.items.filter((item) => item.count > 0).map((item) => [item.atom, item.count]),
        unknown: found.unknownCount,
        total: found.totalCount,
      };
    };

    // 끈 요청은 읽기 표가 채워져 있어도 답이 그대로다.
    expect((await read({ kind: "atoms", atoms: ["육류"], unknown: false })).ids).toEqual([200n, 202n]);
    expect((await read({ kind: "unknown" })).ids).toEqual([203n, 204n, 205n]);
    expect(await itemCounts({ kind: "all" })).toEqual({ atoms: [["육류", 2], ["농산물", 1]], unknown: 3, total: 6 });
    expect((await read({ kind: "all" })).rows.every((row) => row.itemReading === undefined)).toBe(true);

    expect((await read({ kind: "atoms", atoms: ["육류"], unknown: false, withReadings: true })).ids).toEqual([200n, 202n, 203n]);
    expect((await read({ kind: "atoms", atoms: ["농산물"], unknown: true, withReadings: true })).ids).toEqual([201n, 204n, 205n]);
    expect((await read({ kind: "unknown", withReadings: true })).ids).toEqual([205n]);
    // 품목을 골라도 건수는 품목 축을 푼 집합에서 세고, 읽어 낸 품목을 볼지는 그대로 지킨다. 합계는 회차 수라 변하지 않는다.
    const expected: ItemCounts = { atoms: [["육류", 3], ["농산물", 2]], unknown: 1, total: 6 };
    expect(await itemCounts({ kind: "all", withReadings: true })).toEqual(expected);
    expect(await itemCounts({ kind: "atoms", atoms: ["육류"], unknown: false, withReadings: true })).toEqual(expected);

    const all = await read({ kind: "all", withReadings: true });
    const readingOf = (id: bigint) => all.rows.find((row) => row.attemptId === id);
    expect(all.total).toBe(6);
    // 읽어 낸 품목은 eaT 품목 칸(`items`)에 섞지 않고 따로 싣는다.
    expect(readingOf(203n)).toMatchObject({
      items: null,
      itemReading: { source: "title", wordsVersion: "item-words-1", items: [{ item: "육류", certainty: "named", word: "축산물" }] },
    });
    expect(readingOf(200n)).toMatchObject({ items: ["육류"], itemReading: null });
    expect(readingOf(205n)).toMatchObject({ items: null, itemReading: null });
  }, async (client) => {
    await client.unsafe(analysisExtraSeed);
    await client.unsafe(readingSeed);
  });
}, 180_000);
