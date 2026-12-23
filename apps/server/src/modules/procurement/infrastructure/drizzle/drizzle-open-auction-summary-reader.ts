/** @module 책임: 열린 공고 요약 port를 한 번의 조회와 그 행 하나의 매핑으로 구현한다. */
import type {
  OpenAuctionCalendarDayRecord,
  OpenAuctionFacetsRecord,
  OpenAuctionDayMarkRecord,
  OpenAuctionFloorShareRecord,
  OpenAuctionItemCountRecord,
  OpenAuctionRegionCountRecord,
  OpenAuctionSummaryQuery,
  OpenAuctionSummaryReader,
  OpenAuctionSummaryRecord,
} from "../../application/open-auction-summary-reader";
import { postgresInstant, type AuctionReadDatabase } from "./drizzle-auction-reader";
import { readActiveMartBuildLineage } from "./drizzle-mart-build-reader";
import { bidRateValue } from "./postgres-row-values";
import { OPEN_AUCTION_SNAPSHOT } from "./open-auction-queries";
import { openAuctionSummaryQuerySql } from "./open-auction-summary-query";
import { openAuctionFacetsQuerySql } from "../../open-auctions/infrastructure/drizzle/open-auction-facets-query";
import { KST_TIME_ZONE } from "../../domain/kst-month";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

/**
 * 집계 셋을 jsonb로 받는 이유는 한 왕복 안에서 모양이 다른 결과를 함께 돌려받기 위해서다. 날짜별
 * 칸·하한 구성은 행이 여럿이고 나머지는 수 하나라, 나누면 조회가 넷이 되고 그 넷이 서로 다른 시각을
 * 볼 수 있다.
 */
type SummaryRow = Readonly<{
  total_count: number;
  organization_count: number;
  opened_today_count: number;
  announced_unobserved_count: number;
  closing_today_count: number;
  latest_observed_at: PostgresTimestamp | null;
  calendar: readonly { date: string; count: number; releasedCount: number }[] | null;
  floors: readonly { rate: string | null; count: number }[] | null;
  // code_value_id는 문자열이다. jsonb 숫자로 오면 driver가 bigint를 잃는다(ADR 0018).
  sido_counts: readonly RegionCountRow[] | null;
  sigungu_counts: readonly RegionCountRow[] | null;
  region_unobserved_count: number;
  item_counts: readonly { item: OpenAuctionItemCountRecord["item"]; count: number }[] | null;
  item_unobserved_count: number;
  next_closing_day: { date: string; count: number } | null;
}>;

type FacetsRow = Readonly<{
  floor_90: number;
  floor_88: number;
  floor_unobserved: number;
  rebid: number;
  amended: number;
  announced_today: number;
  closing_days: readonly { day: string; count: number }[];
  closing_unobserved: number;
  closing_hours: readonly { hour: number; count: number }[];
  eligibility_sidos: readonly (RegionCountRow & { shapeKeys: readonly string[] })[];
  eligibility_areas: readonly RegionCountRow[];
  eligibility_unobserved: number;
  area_set_count: number | null;
  items: readonly { item: OpenAuctionItemCountRecord["item"]; count: number }[];
  item_unobserved: number;
}>;

type RegionCountRow = Readonly<{
  codeValueId: string;
  code: string;
  scheme: string;
  label: string | null;
  count: number;
}>;

export class DrizzleOpenAuctionSummaryReader implements OpenAuctionSummaryReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async summarizeOpen(query: OpenAuctionSummaryQuery): Promise<OpenAuctionSummaryRecord> {
    // facet 날은 요청이 고르지 않았으면 고른 마감 날, 그것도 없으면 요청 시각의 KST 오늘이다. 마감 날을 골라 둔 화면이 시 막대를 오늘로 그리면
    // 그 막대를 누른 목록(`closesOn`+`closesHour`) 수가 막대 수와 달라진다. 오늘은 요약과 같은 asOf로 정해 두 조회가 다른 날을 보지 않는다.
    const facetDay = query.facets?.day ?? query.closesOnKst ?? query.asOf.toZonedDateTimeISO(KST_TIME_ZONE).toPlainDate().toString();
    const [rows, snapshotLineage, facetRows] = await Promise.all([
      this.database.execute(openAuctionSummaryQuerySql(query)),
      readActiveMartBuildLineage(this.database, OPEN_AUCTION_SNAPSHOT),
      query.facets === undefined
        ? Promise.resolve(null)
        : this.database.execute(openAuctionFacetsQuerySql(query, { day: facetDay, areaCodeValueIds: query.facets.areaCodeValueIds })),
    ]);
    const row = (Array.isArray(rows) ? rows[0] as SummaryRow | undefined : undefined);
    if (row === undefined) {
      // 집계 조회는 행이 없을 수 없다. 없으면 조회가 바뀐 것이므로 0으로 위장하지 않고 드러낸다.
      throw new Error("Open auction summary query returned no row");
    }
    return {
      totalCount: row.total_count,
      organizationCount: row.organization_count,
      openedTodayCount: row.opened_today_count,
      announcedUnobservedCount: row.announced_unobserved_count,
      closingTodayCount: row.closing_today_count,
      floorShares: floorShares(row.floors),
      sidoCounts: regionCounts(row.sido_counts),
      sigunguCounts: regionCounts(row.sigungu_counts),
      regionUnobservedCount: row.region_unobserved_count,
      itemCounts: row.item_counts === null ? [] : row.item_counts.map((entry) => ({ item: entry.item, count: entry.count })),
      itemUnobservedCount: row.item_unobserved_count,
      calendar: calendarDays(row.calendar),
      latestObservedAt: row.latest_observed_at === null ? null : postgresInstant(row.latest_observed_at),
      nextClosingDay: dayMark(row.next_closing_day),
      snapshotLineage,
      ...(facetRows === null ? {} : { facets: facetsOf(firstRow<FacetsRow>(facetRows, "Open auction facets"), facetDay) }),
    };
  }
}

function firstRow<Row>(rows: unknown, name: string): Row {
  const row = Array.isArray(rows) ? rows[0] as Row | undefined : undefined;
  if (row === undefined) throw new Error(`${name} query returned no row`);
  return row;
}

function facetsOf(row: FacetsRow, day: string): OpenAuctionFacetsRecord {
  // 시간은 0~23 스물네 칸을 늘 세운다. 0건인 시를 빼면 화면이 "그 시엔 없다"와 "안 셌다"를 가르지 못한다.
  const counts = Array.from({ length: 24 }, (_, hour) => row.closing_hours.find((entry) => entry.hour === hour)?.count ?? 0);
  return {
    floorRates: [{ floorRate: "90", count: row.floor_90 }, { floorRate: "88", count: row.floor_88 }],
    floorRateUnobserved: row.floor_unobserved,
    changeKinds: [{ changeKind: "rebid", count: row.rebid }, { changeKind: "amended", count: row.amended }],
    announcedToday: row.announced_today,
    closingDays: row.closing_days.map((entry) => ({ day: entry.day, count: entry.count })),
    closingUnobserved: row.closing_unobserved,
    closingHours: { day, counts },
    eligibilitySidos: row.eligibility_sidos.map((entry) => ({ sido: codeOf(entry), shapeKeys: entry.shapeKeys, count: entry.count })),
    eligibilityAreas: row.eligibility_areas.map((entry) => ({ area: codeOf(entry), count: entry.count })),
    eligibilityUnobserved: row.eligibility_unobserved,
    areaSetCount: row.area_set_count,
    items: row.items.map((entry) => ({ item: entry.item, count: entry.count })),
    itemUnobserved: row.item_unobserved,
  };
}

function codeOf(entry: RegionCountRow) {
  return { codeValueId: BigInt(entry.codeValueId), code: entry.code, scheme: entry.scheme, label: entry.label };
}

// jsonb_agg는 행이 하나도 없으면 null이다. 빈 배열과 같은 뜻이라 여기서 한 번만 편다.
function calendarDays(value: SummaryRow["calendar"]): readonly OpenAuctionCalendarDayRecord[] {
  return value === null ? [] : value.map((day) => ({
    date: day.date,
    count: day.count,
    releasedCount: day.releasedCount,
  }));
}

function floorShares(value: SummaryRow["floors"]): readonly OpenAuctionFloorShareRecord[] {
  return value === null ? [] : value.map((share) => ({ rate: bidRateValue(share.rate), count: share.count }));
}

function regionCounts(value: SummaryRow["sido_counts"]): readonly OpenAuctionRegionCountRecord[] {
  return value === null ? [] : value.map((entry) => ({
    codeValueId: BigInt(entry.codeValueId),
    code: entry.code,
    scheme: entry.scheme,
    label: entry.label,
    count: entry.count,
  }));
}

function dayMark(value: SummaryRow["next_closing_day"]): OpenAuctionDayMarkRecord | null {
  return value === null ? null : { date: value.date, count: value.count };
}
