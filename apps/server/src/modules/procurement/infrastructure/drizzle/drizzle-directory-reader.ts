/**
 * @module 책임: 머리 검색 port를 기관 이름(기관 코드의 최신 관측 라벨)·활성 열린 공고 스냅샷·회차 요약의 참가제한지역별 수·공고번호
 * 색인 조회 SQL과 그 행 매핑으로 구현한다(#321).
 */
import { sql, type SQL } from "drizzle-orm";

import type {
  AreaAuctionCountQuery,
  BidNumberLookup,
  DirectoryAuctionRecord,
  DirectoryOpenAuctionRecord,
  DirectoryReader,
  OrganizationNameRecord,
} from "../../application/directory-reader";
import type { Temporal } from "@eatbid/domain";
import { latestRevisionOrder } from "../../../../platform/database/latest-revision-order";
import { postgresInstant, type AuctionReadDatabase } from "./drizzle-auction-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "./drizzle-mart-build-reader";
import { ELIGIBILITY_AREA_ROLE } from "./eligibility-area-sql";
import { OPEN_AUCTION_SNAPSHOT, openScopePredicate } from "./open-auction-queries";
import { organizationLabelSql } from "./organization-label-sql";
import { bidRateValue, bigintValue, observedLabel } from "./postgres-row-values";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

type OrganizationNameRow = Readonly<{ organization_id: string | bigint; label: string | null }>;
type OpenAuctionRow = Readonly<{
  auction_attempt_id: string | bigint;
  organization_id: string | bigint;
  title: string | null;
  display_bid_no: string | null;
  closes_at: PostgresTimestamp;
  floor_rate: string | null;
}>;
type AreaCountRow = Readonly<{ code_value_id: string | bigint; rounds: number }>;
type BuildRow = Readonly<{ build_id: string | bigint | null }>;
type AuctionRow = Readonly<{
  auction_attempt_id: string | bigint;
  display_bid_no: string;
  title: string;
  organization_id: string | bigint | null;
  organization_label: string | null;
  announced_at: PostgresTimestamp;
  deadline_at: PostgresTimestamp;
  opened_at: PostgresTimestamp;
}>;

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

/**
 * 기관마다 이름 하나다. 기관 코드가 여럿이면 가장 나중에 관측된 라벨을 쓴다 — 상세·목록이 쓰는 `organizationLabelSql`과 같은 규칙이라
 * 검색이 부른 이름과 누른 뒤 학교 화면의 이름이 같다. 코드마다 최신 한 줄을 색인 순서로 집는다(1만 기관, 운영 2026-12-11 약 1.2초).
 * 그래서 이 조회는 장식자가 묶어 두고 글자마다 부르지 않는다.
 */
export function organizationNamesQuery(): SQL {
  return sql`
    select distinct on (identifier.organization_id) identifier.organization_id, latest.label
      from core.organization_identifier identifier
      cross join lateral (
        select observation.label, observation.observed_at, observation.code_label_observation_id
          from core.code_label_observation observation
         where observation.code_value_id = identifier.code_value_id
         order by observation.observed_at desc, observation.code_label_observation_id desc
         limit 1) latest
     order by identifier.organization_id, latest.observed_at desc, latest.code_label_observation_id desc`;
}

/** 열림의 정의는 오늘 목록(`openRowsCte`)과 같다 — 활성 스냅샷에서 공고마다 가장 나중 관측, 마감 전이고 취소 표시가 없는 줄. */
export function directoryOpenAuctionsQuery(asOf: Temporal.Instant): SQL {
  return sql`
    with snapshot as (
      select distinct on (snapshot.auction_attempt_id)
             snapshot.auction_attempt_id, snapshot.organization_id, snapshot.title, snapshot.display_bid_no,
             snapshot.closes_at, snapshot.floor_rate, snapshot.source_status_label
        from mart.open_auction_snapshot snapshot
       where snapshot.build_id = ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)}
       order by snapshot.auction_attempt_id, snapshot.observed_at desc
    )
    select snapshot.auction_attempt_id, snapshot.organization_id, snapshot.title, snapshot.display_bid_no,
           snapshot.closes_at, snapshot.floor_rate::text as floor_rate
      from snapshot
     where snapshot.organization_id is not null
       and ${openScopePredicate(sql`snapshot`, asOf.toString())}`;
}

/**
 * 지역 분석과 같은 회차 고르기다 — 활성 요약 revision에 붙은 참가제한지역 코드 그대로, 시도 `전체`로 넓히지 않는다(AGENTS 6). 회차는
 * 재공고 포함이다. 운영(2026-12-11) 178곳 전부 약 0.6초라 발행마다 한 번 세어 둔다.
 */
export function areaAuctionCountsQuery(query: AreaAuctionCountQuery): SQL {
  return sql`
    select link.code_value_id, count(distinct summary.auction_attempt_id)::integer as rounds
      from mart.org_round_summary summary
      join core.auction_revision_code_value link
        on link.auction_revision_id = summary.auction_revision_id
       and link.role = ${ELIGIBILITY_AREA_ROLE}
     where summary.build_id = ${query.roundSummaryBuildId}::bigint
       and summary.floor_rate = ${query.floorRate}::numeric
       and summary.quarantine_reason is null
       and summary.opened_at >= ${query.openedFrom.toString()}::timestamptz
       and summary.opened_at < ${query.openedBefore.toString()}::timestamptz
     group by link.code_value_id`;
}

/**
 * 번호가 맞는 개정본에서 회차를 모으고 회차마다 최신 개정본의 값을 읽는다. 번호 비교는 `auction_revision_display_bid_no_idx`
 * (text_pattern_ops)를 타서 앞부분 찾기도 색인 범위 하나다. 입력은 use case가 공고번호 꼴로 확인했다.
 *
 * 앞부분은 `like`가 아니라 text_pattern_ops의 범위 연산자로 쓴다. 값이 매개변수로 오면 planner가 일반 계획에서 `like $1`의 앞부분을
 * 몰라 색인 전체(개정본 360만 줄)를 읽는다(읽기 계획 검사, #321). `'-'` 다음 글자가 `'.'`이라 `[번호-, 번호.)`가 `번호-%`와 같다.
 */
export function auctionsByBidNumberQuery(lookup: BidNumberLookup, limit: number): SQL {
  const matches = lookup.kind === "exact"
    ? sql`revision.display_bid_no = ${lookup.displayBidNo}`
    : sql`revision.display_bid_no ~>=~ ${`${lookup.displayBidNoPrefix}-`} and revision.display_bid_no ~<~ ${`${lookup.displayBidNoPrefix}.`}`;
  return sql`
    with matched as (
      select revision.auction_attempt_id, max(revision.display_bid_no) as matched_bid_no
        from core.auction_revision revision
       where ${matches}
       group by revision.auction_attempt_id
    )
    select matched.auction_attempt_id,
           coalesce(latest.display_bid_no, matched.matched_bid_no) as display_bid_no,
           latest.title, latest.announced_at, latest.deadline_at, latest.opened_at,
           purchaser.organization_id,
           case when purchaser.organization_id is null then null
                else ${organizationLabelSql(sql`purchaser.organization_id`)} end as organization_label
      from matched
      cross join lateral (
        select revision.auction_revision_id, revision.display_bid_no, revision.title,
               revision.announced_at, revision.deadline_at, revision.opened_at
          from core.auction_revision revision
         where revision.auction_attempt_id = matched.auction_attempt_id
         order by ${latestRevisionOrder("revision")}
         limit 1) latest
      left join lateral (
        select buyer.organization_id
          from core.auction_organization buyer
         where buyer.auction_revision_id = latest.auction_revision_id
           and buyer.role = 'purchaser'
         order by buyer.organization_id
         limit 1) purchaser on true
     order by latest.announced_at desc nulls last, matched.auction_attempt_id desc
     limit ${limit}`;
}

function requiredInstant(value: PostgresTimestamp): Temporal.Instant | null {
  return value === null ? null : postgresInstant(value);
}

// @plan-waiver seq-scan core.auction_revision_code_value owner=#321 reason="참가제한지역 178곳의 지난 12달 회차 수를 한 번에 세는 집계라 창 안 요약 전체와 지역 link를 잇는다(운영 약 0.6초). 검색마다가 아니라 회차 요약 발행마다 한 번 센다" moveTrigger="운영 평균 3초 초과면 참가제한지역별 회차 수를 mart로 옮김(docs/operations/read-plan-check.md)"
// @plan-waiver large-sort owner=#321 reason="기관 이름 전부와 지역별 회차 수를 한 번에 읽는 집계다. 둘 다 검색마다가 아니라 서버가 묶어 두고 발행마다 한 번 읽는다" moveTrigger="운영 평균 3초 초과면 이름 목록·지역 회차 수를 mart로 옮김(docs/operations/read-plan-check.md)"
export class DrizzleDirectoryReader implements DirectoryReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async organizationNames(): Promise<readonly OrganizationNameRecord[]> {
    return rows<OrganizationNameRow>(await this.database.execute(organizationNamesQuery())).flatMap((row) => {
      const label = observedLabel(row.label);
      // 라벨이 관측되지 않은 기관은 이름으로 찾을 수 없다. 지어 부르지 않는다(AGENTS 3).
      return label === null ? [] : [{ organizationId: bigintValue(row.organization_id), label }];
    });
  }

  async openAuctions(asOf: Temporal.Instant): Promise<readonly DirectoryOpenAuctionRecord[]> {
    return rows<OpenAuctionRow>(await this.database.execute(directoryOpenAuctionsQuery(asOf))).map((row) => ({
      auctionAttemptId: bigintValue(row.auction_attempt_id),
      organizationId: bigintValue(row.organization_id),
      title: observedLabel(row.title),
      displayBidNo: observedLabel(row.display_bid_no),
      closesAt: requiredInstant(row.closes_at),
      floorRate: bidRateValue(row.floor_rate),
    }));
  }

  async activeRoundSummaryBuildId(): Promise<bigint | null> {
    const row = rows<BuildRow>(
      await this.database.execute(sql`select ${activeMartBuildId(ORG_ROUND_SUMMARY)} as build_id`),
    )[0];
    return row?.build_id == null ? null : bigintValue(row.build_id);
  }

  async areaAuctionCounts(query: AreaAuctionCountQuery): Promise<ReadonlyMap<bigint, number>> {
    const result = rows<AreaCountRow>(await this.database.execute(areaAuctionCountsQuery(query)));
    return new Map(result.map((row) => [bigintValue(row.code_value_id), row.rounds]));
  }

  async auctionsByBidNumber(lookup: BidNumberLookup, limit: number): Promise<readonly DirectoryAuctionRecord[]> {
    return rows<AuctionRow>(await this.database.execute(auctionsByBidNumberQuery(lookup, limit))).map((row) => ({
      auctionAttemptId: bigintValue(row.auction_attempt_id),
      displayBidNo: row.display_bid_no,
      title: row.title,
      organizationId: row.organization_id === null ? null : bigintValue(row.organization_id),
      organizationLabel: observedLabel(row.organization_label),
      announcedAt: requiredInstant(row.announced_at),
      deadlineAt: requiredInstant(row.deadline_at),
      openedAt: requiredInstant(row.opened_at),
    }));
  }
}
