/**
 * @module 책임: mart build와 그 뒤 수집을 함께 읽는 검사의 PostgreSQL 자료다(ADR 0139, 0140). 수집 회차 하나를 원장(run, publication, publication_record)과
 * core 개정본까지 심고, 회차 요약과 업체 회차의 build는 dataplane 빌더의 SQL 사본(`*-fill.sql`)으로 채운다. 이름과 번호는 지어낸 것이다.
 *
 * 원본 관측 표는 읽지 않으므로 외래 키를 끄고 채우지 않는다. CHECK 제약은 켜져 있다.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { sqlText, type TestSql } from "./disposable-database.fixture";

/** 합성 사업자등록번호다. 검증번호 규칙만 만족하며 실재하는 업체의 번호가 아니다. */
export const COLLECTED_BUSINESS_NUMBER = "9000000016";
/** 투찰이 없는 사업장의 번호다. 넣을 지역으로만 공고를 센다. 역시 합성 번호다. */
export const AREA_ONLY_BUSINESS_NUMBER = "9000000020";
export const MY_PARTY = 7701;
export const OTHER_PARTY = 7702;
/**
 * 시도 11은 정부 체계의 92와, 시군구 21은 91과 `exact`로 하나만 대응한다. 번호 순서를 엇갈리게 두어 대응 배열의 짝이 어긋나면 드러난다. 시도 11은 다른
 * 체계의 95와도 `exact`라, 선언한 체계의 대응만 골라야 하나로 정해진다. 시도 12는 정부 체계의 둘과 대응해 번역하지 못하고, 시군구 22는 `overlaps`뿐이다.
 */
export const REGIONS = { sido: { one: 11, two: 12 }, sigungu: { one: 21, two: 22 } } as const;
/** 따로 적지 않은 공고에 걸린 참가제한지역이다. */
export const ELIGIBILITY_AREA = 71;
export const OTHER_ELIGIBILITY_AREA = 72;
export const EAT_REGION_SCHEME = "eat:auction-location-sigungu";
/** code release가 있는 체계다. 이 체계를 선언한 build는 관측 코드를 번역해 싣는다. */
export const GOVERNMENT_REGION_SCHEME = "test:government-region";

const SOURCE_RELEASE_ID = "00000000-0000-4000-9000-000000001344";
export const PURCHASER = 301;
export const OTHER_PURCHASER = 302;
/** 품목 코드다. 이름과 뜻은 보지 않는다. */
export const ITEMS = [96, 97] as const;

/** 명단 한 줄이다. 순위를 비우면(null) 원천이 순위를 매기지 않은 투찰이다. */
export interface BidObservation {
  readonly party: number;
  readonly rate: string;
  readonly rank: number | null;
}

export interface RoundObservation {
  readonly attempt: number;
  /** 개정본 번호다. 정규화 기록 번호도 같다. */
  readonly revision: number;
  /** 관측 번호다. 비우면 개정본 번호와 같다. 최신 개정본은 관측 번호로 고른다. */
  readonly observation?: number;
  readonly status: string;
  readonly openedAt: string | null;
  readonly announcedAt?: string | null;
  readonly base?: string | null;
  readonly planned?: string | null;
  readonly sido?: number;
  readonly sigungu?: number;
  readonly eligibilityAreas?: readonly number[];
  /** 비우면 90%다. null이면 원천이 하한율을 적지 않은 공고다. */
  readonly floor?: string | null;
  readonly items?: readonly number[];
  readonly purchaser?: number;
  /** 명단이다. 업체 번호만 적으면 순위는 적은 차례고 사정률은 하한 위다. 0곳이면 빈 명단이고, null이면 명단을 말하지 않는 개정본이다. */
  readonly roster: readonly (number | BidObservation)[] | null;
  /** 낙찰 업체와 예정가격 대비 낙찰률이다. 그 업체가 여러 번 넣었으면 `ordinal`로 낙찰된 줄을 정한다. */
  readonly award?: { readonly party: number; readonly rate: string; readonly ordinal?: number };
  /** 재공고면 앞 공고다. */
  readonly parent?: number;
}

export interface Collection {
  readonly mode: "poll-open" | "poll-results" | "daily-reconcile" | "replay";
  readonly endedAt: string;
  /** 마지막 묶음을 core에 반영한 시각이다. */
  readonly progressedAt: string;
  /** `projecting`이면 core에는 이미 들어갔지만 발행이 끝나지 않은 회차다. */
  readonly state?: "published" | "projecting";
  readonly rounds: readonly RoundObservation[];
}

const literal = (value: string | number | bigint | null): string =>
  value === null ? "null" : typeof value === "string" ? `'${sqlText(value)}'` : value.toString();

export async function seedCollectedIdentities(owner: TestSql): Promise<void> {
  await owner.unsafe("set session_replication_role = replica");
  await owner.unsafe(`
    insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy) overriding system value values
      (1, 'eat:auction-location-sido', 'aT', 'source-managed', 'effective-dated'),
      (2, '${EAT_REGION_SCHEME}', 'aT', 'source-managed', 'effective-dated'),
      (3, 'eat:organization', 'aT', 'source-managed', 'effective-dated'),
      (4, 'eat:supplier-account', 'aT', 'source-managed', 'effective-dated'),
      (5, 'eat:bid-status', 'aT', 'source-managed', 'effective-dated'),
      (6, 'eat:award-method', 'aT', 'source-managed', 'effective-dated'),
      (7, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated'),
      (8, 'eat:business-number', 'aT', 'source-managed', 'effective-dated'),
      (9, '${GOVERNMENT_REGION_SCHEME}', 'test', 'source-managed', 'effective-dated'),
      (10, 'test:region-shape', 'test', 'source-managed', 'effective-dated'),
      (11, 'test:item', 'test', 'source-managed', 'effective-dated');
    insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values
      (${REGIONS.sido.one}, 1, '48'), (${REGIONS.sido.two}, 1, '26'), (${REGIONS.sigungu.one}, 2, '653'), (${REGIONS.sigungu.two}, 2, '605'),
      (31, 3, 'ORG-1'), (41, 4, 'ACCOUNT-1'), (42, 4, 'ACCOUNT-2'), (51, 5, '002'), (61, 6, '001'), (${ELIGIBILITY_AREA}, 7, '4801'), (81, 8, '${COLLECTED_BUSINESS_NUMBER}'),
      (91, 9, '4825000000'), (92, 9, '4800000000'), (93, 9, '2600000000'), (94, 9, '2623000000'), (${OTHER_ELIGIBILITY_AREA}, 7, '2601'), (95, 10, 'GN'),
      (32, 3, 'ORG-2'), (${ITEMS[0]}, 11, '1'), (${ITEMS[1]}, 11, '2');
    insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id) values
      (${REGIONS.sido.one}, '가온도', 'und', '2026-12-01T00:00:00Z', 1), (${REGIONS.sido.two}, '나래도', 'und', '2026-12-01T00:00:00Z', 1),
      (${REGIONS.sigungu.one}, '가온시', 'und', '2026-12-01T00:00:00Z', 1), (${REGIONS.sigungu.two}, '나래구', 'und', '2026-12-01T00:00:00Z', 1),
      (31, '가온중학교', 'und', '2026-12-01T00:00:00Z', 1);
    insert into core.code_mapping (from_code_value_id, to_code_value_id, relation, valid_from, evidence_observation_id, status) values
      (${REGIONS.sigungu.one}, ${REGIONS.sido.one}, 'parent', '2012-06-30T15:00:00Z', 1, 'reviewed'),
      (${REGIONS.sigungu.two}, ${REGIONS.sido.two}, 'parent', '2012-06-30T15:00:00Z', 1, 'reviewed'),
      (${REGIONS.sido.one}, 92, 'exact', '2012-06-30T15:00:00Z', 1, 'reviewed'),
      (${REGIONS.sido.one}, 95, 'exact', '2012-06-30T15:00:00Z', 1, 'reviewed'),
      (${REGIONS.sido.two}, 93, 'exact', '2012-06-30T15:00:00Z', 1, 'reviewed'),
      (${REGIONS.sido.two}, 94, 'exact', '2012-06-30T15:00:00Z', 1, 'reviewed'),
      (${REGIONS.sigungu.one}, 91, 'exact', '2012-06-30T15:00:00Z', 1, 'reviewed'),
      (${REGIONS.sigungu.two}, 94, 'overlaps', '2012-06-30T15:00:00Z', 1, 'reviewed');
    insert into core.code_release (source_release_id, code_scheme_id, source_version, published_at, promoted_grain, source_row_count, member_count, excluded_row_count)
    values ('${SOURCE_RELEASE_ID}', 9, 'v1', null, array['sigungu'], 4, 4, 0);
    insert into core.organization (organization_id, type, canonical_name) overriding system value values (${PURCHASER}, 'school', null), (${OTHER_PURCHASER}, 'school', null);
    insert into core.organization_identifier (organization_id, code_value_id, observation_id) values (${PURCHASER}, 31, 1), (${OTHER_PURCHASER}, 32, 1);
    insert into core.supplier_party (supplier_party_id, type, business_number_code_value_id) overriding system value
      values (${MY_PARTY}, 'company', 81), (${OTHER_PARTY}, 'company', null);
    insert into core.source_supplier_account (source_supplier_account_id, supplier_party_id, source_system, account_code_value_id, observation_id) overriding system value
      values (${MY_PARTY}, ${MY_PARTY}, 'eat', 41, 1), (${OTHER_PARTY}, ${OTHER_PARTY}, 'eat', 42, 1);
    insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
    values ('${SOURCE_RELEASE_ID}', 'eat', 'eat-2026-12-14', 'planned', '2026-12-14T00:00:00Z');
  `);
}

/** 수집 회차 하나를 원장과 core에 심고 발행 id를 돌려준다. 발행을 끝내는 시각은 `progressedAt`이다. */
export async function collect(owner: TestSql, collection: Collection): Promise<string> {
  const published = (collection.state ?? "published") === "published";
  const [runId, publicationId] = [crypto.randomUUID(), crypto.randomUUID()];
  const count = collection.rounds.length;
  await owner`insert into ingest.run (run_id, mode, status, build_sha, parser_version, workflow_name, started_at, ended_at, expected_count, captured_count,
      published_count, excluded_count)
    values (${runId}, ${collection.mode}, ${published ? "published" : "validated"}, ${"a".repeat(40)}, 'eat-v7', ${runId.slice(0, 8)},
      ${collection.endedAt}::timestamptz - interval '5 minutes', ${published ? collection.endedAt : null}, ${count}, ${count}, ${published ? count : 0}, 0)`;
  await owner`insert into ingest.publication (publication_id, run_id, status, validated_at, activated_at, expected_count, normalized_count, published_count,
      canonical_fingerprint, projector_version, projected_member_count, projection_progressed_at)
    values (${publicationId}, ${runId}, ${published ? "published" : "projecting"}, ${collection.endedAt}::timestamptz - interval '1 minute',
      ${published ? collection.endedAt : null}, ${count}, ${count}, ${published ? count : 0}, ${published ? "c".repeat(64) : null},
      ${published ? "projector-1" : null}, ${count}, ${collection.progressedAt})`;
  for (const round of collection.rounds) {
    await owner`insert into ingest.publication_record (publication_id, normalized_record_id) values (${publicationId}, ${round.revision})`;
    await seedRevision(owner, round);
  }
  return publicationId;
}

const partyOf = (bid: number | BidObservation): number => (typeof bid === "number" ? bid : bid.party);

async function seedRevision(owner: TestSql, round: RoundObservation): Promise<void> {
  const { attempt, revision, roster } = round;
  const observation = round.observation ?? revision;
  const announcedAt = round.announcedAt === undefined ? "2026-12-10T00:00:00Z" : round.announcedAt;
  const base = round.base === undefined ? "10000000.00" : round.base;
  const planned = round.planned === undefined ? "9950000.00" : round.planned;
  const floor = round.floor === undefined ? "90.000" : round.floor;
  const { award } = round;
  const awardedOrdinal = award === undefined ? null : award.ordinal ?? (roster ?? []).findIndex((bid) => partyOf(bid) === award.party);
  await owner`insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value
    values (${attempt}, 'eat', ${`external-${attempt}`}) on conflict do nothing`;
  await owner`insert into core.auction_revision
      (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no, source_status, title, source_category_label,
       announced_at, opened_at, base_amount, planned_amount, floor_rate, currency, roster_submission_count, source_roster_size, lineage_observed)
    overriding system value
    values (${revision}, ${attempt}, ${revision}, ${observation}, ${revision.toString(16).padStart(64, "0")}, ${`가상-${attempt}`}, ${round.status},
      ${`합성 공고 ${attempt}`}, ' 육류 ', ${announcedAt}, ${round.openedAt}, ${base}, ${planned}, ${floor}, 'KRW', ${roster?.length ?? null}, ${roster?.length ?? null}, true)`;
  await owner`insert into core.auction_organization (auction_revision_id, organization_id, role) values (${revision}, ${round.purchaser ?? PURCHASER}, 'purchaser')`;
  const codes = [
    [61, "award_method"], [round.sido ?? REGIONS.sido.one, "location_sido"], [round.sigungu ?? REGIONS.sigungu.one, "location_sigungu"],
    ...(round.eligibilityAreas ?? [ELIGIBILITY_AREA]).map((area) => [area, "eligibility_area"] as const),
    ...(round.items ?? []).map((item) => [item, "item"] as const),
  ] as const;
  for (const [code, role] of codes) {
    await owner`insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role) values (${revision}, ${code}, ${role})`;
  }
  for (const [ordinal, bid] of (roster ?? []).entries()) {
    const party = partyOf(bid);
    const written = typeof bid === "number" ? { rate: `9${ordinal + 1}.500`, rank: ordinal + 1 } : bid;
    const rate = ordinal === awardedOrdinal && award !== undefined ? award.rate : written.rate;
    await owner`insert into core.bid_submission
        (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, amount, effective_amount, currency,
         bid_rate, rank, source_status_code_value_id, observation_id, supplier_label)
      values (${revision}, ${attempt}, ${round.openedAt}, ${ordinal}, ${party}, ${party}, 9000000.00, 9000000.00, 'KRW', ${rate}, ${written.rank}, 51, ${observation},
        ${`업체 ${party}`})`;
  }
  if (award !== undefined) {
    await owner`insert into core.award_decision
        (auction_revision_id, auction_attempt_id, awarded_roster_ordinal, source_supplier_account_id, supplier_party_id, awarded_at, awarded_amount, currency,
         awarded_rate, source_status_code_value_id, observation_id)
      values (${revision}, ${attempt}, ${awardedOrdinal}, ${award.party}, ${award.party}, ${round.openedAt}, 9000000.00, 'KRW',
        ${award.rate}, 51, ${observation})`;
  }
  if (round.parent !== undefined) {
    await owner`insert into core.auction_attempt_link (auction_revision_id, from_auction_attempt_id, to_auction_attempt_id, relation, observation_id)
      values (${revision}, ${attempt}, ${round.parent}, 'parent', ${observation})`;
  }
}

/** 반영 중이던 발행을 끝낸다. */
export async function finishPublication(owner: TestSql, publicationId: string, finishedAt: string): Promise<void> {
  await owner`update ingest.publication set status = 'published', activated_at = ${finishedAt}, published_count = normalized_count,
      canonical_fingerprint = ${"c".repeat(64)}, projector_version = 'projector-1', projection_progressed_at = ${finishedAt}
    where publication_id = ${publicationId}`;
  await owner`update ingest.run set status = 'published', ended_at = ${finishedAt}, published_count = expected_count
    where run_id = (select run_id from ingest.publication where publication_id = ${publicationId})`;
}

const fillSqlOf = (file: string) => readFileSync(resolve(import.meta.dir, file), "utf8");
/** 빌더가 `plausibility.py`에서 받는 값이다. */
const PLAUSIBILITY = { gap_days: 45, comparable_min: 0.5, comparable_max: 2 } as const;

export interface MartBuildTimes {
  /** build가 core를 읽은 시각이다. */
  readonly readAt: string;
  readonly activatedAt: string;
}

/** 빌더의 SQL로 build 하나를 채우고 활성으로 바꾼다. build 번호를 돌려준다. */
async function buildMart(owner: TestSql, input: MartBuildTimes & {
  readonly martName: "org_round_summary" | "firm_round_entry";
  readonly regionScheme: string;
  readonly fillSql: string;
  readonly parameters: Readonly<Record<string, string | number>>;
}): Promise<bigint> {
  const { martName, regionScheme, readAt, activatedAt } = input;
  const [build] = await owner<{ build_id: string }[]>`
    insert into mart.build (mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at, fill_started_at)
    values (${martName}, ${SOURCE_RELEASE_ID}, ${`t-${readAt}`.slice(0, 32)}, ${"b".repeat(40)}, ${regionScheme}, 'building',
      ${readAt}, ${readAt}::timestamptz - interval '2 minutes', ${readAt})
    returning build_id::text`;
  if (build === undefined) throw new Error("build를 만들지 못했다");
  const parameters: Readonly<Record<string, string | number | bigint>> = { build_id: BigInt(build.build_id), as_of: readAt, ...PLAUSIBILITY, ...input.parameters };
  await owner.unsafe(input.fillSql.replace(/%\((\w+)\)s/g, (_, name: string) => {
    const value = parameters[name];
    if (value === undefined) throw new Error(`빌더 SQL의 새 매개변수다: ${name}`);
    return literal(value);
  }));
  await owner`update mart.build set status = 'superseded', superseded_at = ${activatedAt} where mart_name = ${martName} and status = 'active'`;
  await owner`update mart.build set status = 'active', computed_at = ${activatedAt}, activated_at = ${activatedAt}, row_count = 1
    where build_id = ${build.build_id}::bigint`;
  return BigInt(build.build_id);
}

const roundSummaryFillSql = fillSqlOf("org-round-summary-fill.sql");
const firmRoundFillSql = fillSqlOf("firm-round-entry-fill.sql");

export function buildRoundSummary(owner: TestSql, input: MartBuildTimes & { readonly regionScheme?: string }): Promise<bigint> {
  const regionScheme = input.regionScheme ?? EAT_REGION_SCHEME;
  return buildMart(owner, {
    ...input,
    martName: "org_round_summary",
    regionScheme,
    fillSql: roundSummaryFillSql,
    parameters: { quarantine_reason: "opening-gap-over-45-days", region_scheme: regionScheme, visible_at: input.activatedAt },
  });
}

export function buildFirmRounds(owner: TestSql, input: MartBuildTimes): Promise<bigint> {
  return buildMart(owner, { ...input, martName: "firm_round_entry", regionScheme: EAT_REGION_SCHEME, fillSql: firmRoundFillSql, parameters: {} });
}
