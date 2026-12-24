/**
 * @module 책임: 활성 build의 회차 요약과 그 뒤에 수집된 공고의 core 사실을 한 관계로 합치는 SQL을 소유한다(ADR 0139). core 쪽 식은 mart 빌더
 * `apps/dataplane/src/eatbid/mart/org_round_summary.py`와 같은 규칙이고, 두 결과가 같은지는 통합 시험이 모든 열로 견준다.
 */
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../latest-revision-order";
import type { TransactionHandle } from "../unit-of-work";
import type { CollectedRounds, RegionTranslation, RoundSummarySource } from "./round-summary-basis";
import { roundSummarySourceOf } from "./round-summary-source";

/** 개찰이 공고보다 이만큼 넘게 뒤인 회차는 원천의 입력 오류로 보고 화면에서 뺀다. 빌더의 `plausibility.py`와 같은 값이다. */
const IMPLAUSIBLE_OPENING_GAP_DAYS = sql.raw("45");
/** 예정가격이 기초금액의 이 배수 밖이면 두 금액은 같은 것을 센 값이 아니라서 기초금액 기준 비율을 만들지 않는다. 역시 `plausibility.py`의 값이다. */
const COMPARABLE_PLANNED_TO_BASE = { min: sql.raw("0.5"), max: sql.raw("2") };
/** 낙찰 사정률의 절댓값이 이 수 이상이면 원천이 다른 값을 적은 것이다. 옮긴 값이 열(`numeric(9,4)`)을 넘쳐 조회 전체가 실패하므로 값만 비운다. 역시 `plausibility.py`의 값이다. */
const PLAUSIBLE_BID_RATE_LIMIT = sql.raw("10000");

/** 관계가 내는 열이다. 두 쪽이 같은 순서와 자료형이어야 바깥 조건이 양쪽으로 밀려 들어간다. 분석 전용 열은 build에만 있어 싣지 않는다. */
const COLUMNS = [
  "auction_attempt_id", "auction_revision_id", "organization_id", "item_label", "announced_at", "opened_at", "floor_rate",
  "award_method_code_value_id", "base_amount", "planned_amount", "currency", "day_floor_amount", "day_floor_bid_rate", "awarded_bid_rate",
  "list_count", "region_sido_code_value_id", "region_sigungu_code_value_id", "winner_supplier_party_id", "quarantine_reason", "result_visible_at",
] as const;
const STORED_COLUMNS = sql.join(COLUMNS.map((column) => sql`stored.${sql.identifier(column)}`), sql`, `);

/** 찾는 회차 줄의 별칭으로 적는 조건이다. */
type RoundCondition = (round: SQL) => SQL;

export interface RoundSummaryRelation {
  /** 회차 요약 전체다. 개찰 시각 범위나 공고 id 배열처럼 상수 조건으로 좁히는 조회가 `from ${rows} summary`로 쓴다. */
  readonly rows: SQL;
  /**
   * 다른 표에서 나온 공고마다 회차 요약 한 줄을 찾는다. `cross join ${at(...)} summary`나 `left join ${at(...)} summary on true`로 쓴다. 조건은 찾는
   * 줄의 별칭을 받아 적는다. 줄은 많아야 하나라 `limit 1`이 답을 바꾸지 않는다. 그 limit이 활성 요약 전체(운영 200만 줄)를 해시하는 계획을 막는다.
   */
  readonly at: (auctionAttemptId: SQL, condition?: RoundCondition) => SQL;
}

/** 활성 build가 없으면 `source`가 null이고 줄이 없는 관계다. */
export function roundSummaryRelation(source: RoundSummarySource | null): RoundSummaryRelation {
  if (source === null) {
    const none = sql`select ${STORED_COLUMNS} from mart.org_round_summary stored where false`;
    return { rows: sql`(${none})`, at: (_attempt, condition) => picked(none, condition) };
  }
  const { collected } = source;
  if (collected === null) {
    return {
      rows: sql`(${storedRounds(source, sql`true`)})`,
      at: (attempt, condition) => picked(storedRounds(source, sql`stored.auction_attempt_id = ${attempt}`), condition),
    };
  }
  const ids = sql`${collected.auctionAttemptIds}::bigint[]`;
  return {
    rows: sql`(
      ${storedRounds(source, sql`stored.auction_attempt_id <> all(${ids})`)}
      union all
      ${collectedRounds(source, sql`unnest(${ids}, ${collected.resultPublishedAt}::timestamptz[])`)}
    )`,
    at: (attempt, condition) => picked(sql`
      ${storedRounds(source, sql`stored.auction_attempt_id = ${attempt} and ${attempt} <> all(${ids})`)}
      union all
      ${collectedRounds(source, collectedRoundOf(attempt, collected))}`, condition),
  };
}

/** 이 스냅샷의 회차 요약이다. 활성 build가 없으면 null이고, 그때 조회는 빈 결과다(ADR 0011). */
export async function roundSummaryOf(snapshot: TransactionHandle): Promise<RoundSummaryRelation | null> {
  const source = await roundSummarySourceOf(snapshot);
  return source === null ? null : roundSummaryRelation(source);
}

function picked(rows: SQL, condition: RoundCondition = () => sql`true`): SQL {
  return sql`lateral (select picked.* from (${rows}) picked where ${condition(sql`picked`)} limit 1)`;
}

function storedRounds(source: RoundSummarySource, condition: SQL): SQL {
  return sql`select ${STORED_COLUMNS} from mart.org_round_summary stored where stored.build_id = ${source.buildId}::bigint and ${condition}`;
}

function collectedRoundOf(attempt: SQL, collected: CollectedRounds): SQL {
  const ids = sql`${collected.auctionAttemptIds}::bigint[]`;
  return sql`(select ${attempt}, (${collected.resultPublishedAt}::timestamptz[])[array_position(${ids}, ${attempt})] where ${attempt} = any(${ids}))`;
}

/**
 * 공고마다 최신 개정본 하나를 요약한다. 공고 시각·기초금액이 없거나 구매기관이 없는 개정본은 빌더처럼 행을 내지 않는다.
 *
 * `결과가 처음 보인 시각`은 build에 이미 명단이 있던 회차면 그 값을 잇고, 아니면 명단을 처음 실은 발행이 끝난 시각이다. build 뒤에 처음 수집한 공고도
 * 같다. 다음 build의 빌더도 같은 시각을 적어, build가 바뀌어도 이 시각이 바뀌지 않는다. 예외는 둘이다(ADR 0139 결정 5) — 재처리만 실은 명단은 발행 시각이 없어
 * build 전까지 모름(null)이고, build가 반영 중인 발행을 읽었으면 그 build가 활성이 될 때 몇 분 이른 시각으로 바뀐다.
 *
 * 구매기관, 낙찰 결정, 앞 build의 요약은 한 줄뿐인데도 `limit 1`로 찾는다. 그냥 join하면 수집한 공고가 2만 건을 넘을 때 planner가 이 표 전체(운영 200만 줄)를
 * 읽는 hash나 merge로 바꿔 조회가 몇 초로 뛴다.
 */
function collectedRounds(source: RoundSummarySource, keys: SQL): SQL {
  const comparable = sql`latest.planned_amount > 0 and latest.base_amount > 0
    and latest.planned_amount >= latest.base_amount * ${COMPARABLE_PLANNED_TO_BASE.min}
    and latest.planned_amount <= latest.base_amount * ${COMPARABLE_PLANNED_TO_BASE.max}`;
  const baseRelative = (rate: SQL, condition: SQL = comparable) =>
    sql`case when ${condition} then round(${rate} * latest.planned_amount / latest.base_amount, 4)::numeric(9, 4) end`;
  return sql`
    select key.auction_attempt_id, latest.auction_revision_id, purchaser.organization_id,
           nullif(btrim(coalesce(latest.source_category_label, '')), ''), latest.announced_at, latest.opened_at, latest.floor_rate,
           ${codeValueOf("award_method")}, latest.base_amount, latest.planned_amount, latest.currency,
           case when latest.planned_amount > 0 then (floor(latest.floor_rate / 100 * latest.planned_amount * 100) / 100)::numeric(18, 2) end,
           ${baseRelative(sql`latest.floor_rate`)}, ${baseRelative(sql`award.awarded_rate`, sql`abs(award.awarded_rate) < ${PLAUSIBLE_BID_RATE_LIMIT} and ${comparable}`)},
           nullif(latest.roster_submission_count, 0),
           ${regionOf("location_sido", source.regionTranslation)}, ${regionOf("location_sigungu", source.regionTranslation)},
           award.supplier_party_id,
           case when latest.opened_at > latest.announced_at + make_interval(days => ${IMPLAUSIBLE_OPENING_GAP_DAYS})
                then 'opening-gap-over-45-days'::varchar end,
           case when nullif(latest.roster_submission_count, 0) is null then null
                when prior.list_count is not null then prior.result_visible_at
                else key.result_published_at end
      from ${keys} key(auction_attempt_id, result_published_at)
      cross join lateral (
        select revision.* from core.auction_revision revision
         where revision.auction_attempt_id = key.auction_attempt_id
         order by ${latestRevisionOrder("revision")}
         limit 1
      ) latest
      cross join lateral (
        select organization.organization_id from core.auction_organization organization
         where organization.auction_revision_id = latest.auction_revision_id and organization.role = 'purchaser'
         order by organization.organization_id
         limit 1
      ) purchaser
      left join lateral (
        select decision.awarded_rate, decision.supplier_party_id from core.award_decision decision
         where decision.auction_revision_id = latest.auction_revision_id
         limit 1
      ) award on true
      left join lateral (
        select stored.list_count, stored.result_visible_at from mart.org_round_summary stored
         where stored.build_id = ${source.buildId}::bigint and stored.auction_attempt_id = key.auction_attempt_id
         limit 1
      ) prior on true
     where latest.announced_at is not null and latest.base_amount is not null`;
}

/** 개정본의 역할마다 코드값은 하나다(빌더는 둘이면 표의 기본 키 위반으로 실패한다). 쓰지 않는 조회에서는 계산하지 않도록 join 대신 부분질의로 읽는다. */
function codeValueOf(role: "award_method" | "location_sido" | "location_sigungu"): SQL {
  return sql`(select observed.code_value_id from core.auction_revision_code_value observed
               where observed.auction_revision_id = latest.auction_revision_id and observed.role = ${role} limit 1)`;
}

/** build가 선언한 체계의 지역 코드다. 같은 체계면 그대로, 다른 체계면 대응이 있을 때만 옮기고 아니면 null이다. */
function regionOf(role: "location_sido" | "location_sigungu", translation: RegionTranslation | null): SQL {
  if (translation === null) return codeValueOf(role);
  return sql`(
    select case when value.code_scheme_id = ${translation.codeSchemeId}::bigint then value.code_value_id
                else (${translation.toCodeValueIds}::bigint[])[array_position(${translation.fromCodeValueIds}::bigint[], value.code_value_id)] end
      from core.code_value value
     where value.code_value_id = ${codeValueOf(role)})`;
}
