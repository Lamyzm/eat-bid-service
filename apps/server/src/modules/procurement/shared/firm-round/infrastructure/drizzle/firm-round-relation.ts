/**
 * @module 책임: 활성 build의 업체 회차와 그 뒤에 수집된 공고의 core 사실을 한 관계로 합치는 SQL을 소유한다(ADR 0140). core 쪽 식은 mart 빌더
 * `apps/dataplane/src/eatbid/mart/firm_round.py`와 같은 규칙이고, 두 결과가 같은지는 통합 시험이 모든 열로 견준다.
 */
import { sql, type SQL } from "drizzle-orm";

import {
  baseRelativeRate,
  codeValueOf,
  latestRevisionOf,
  openedImplausiblyLate,
  plausibleBidRate,
} from "../../../../../../platform/database/round-summary/collected-round";
import type { CollectedFirmRounds, FirmRoundSource } from "../../application/firm-round-source";

/** build가 줄을 싣는 기간이다. 빌더의 `ROW_PERIOD_MONTHS`와 같은 값이다. */
const ROW_PERIOD_MONTHS = sql.raw("24");

/** 관계가 내는 열이다. 두 쪽이 같은 순서와 자료형이어야 바깥 조건이 양쪽으로 밀려 들어간다. */
const COLUMNS = [
  "supplier_party_id", "opened_at", "auction_attempt_id", "organization_id", "award_method_code_value_id", "floor_rate",
  "item_class_code_value_id", "roster_size", "submission_count", "bid_base_rate", "day_floor_bid_rate", "awarded_bid_rate", "result",
  "winner_supplier_party_id", "supplier_label",
] as const;
const STORED_COLUMNS = sql.join(COLUMNS.map((column) => sql`stored.${sql.identifier(column)}`), sql`, `);

/**
 * 두 갈래 모두 업체나 기관 하나로 좁혀야 색인을 쓴다. 좁히지 않은 전체 관계는 내지 않는다 — build는 두 해 동안의 모든 투찰이고, 수집분도 공고마다 명단을 통째로 읽는다.
 */
export interface FirmRoundRelation {
  /** 업체 하나의 줄이다. `from ${rounds.ofFirm(…)} entry`로 쓴다. 인자는 값이나 바깥 줄의 열이다. */
  readonly ofFirm: (supplierPartyId: SQL) => SQL;
  /** 구매기관 하나의 공고에 넣은 모든 업체의 줄이다. */
  readonly ofOrganization: (organizationId: SQL) => SQL;
}

export function firmRoundRelation(source: FirmRoundSource): FirmRoundRelation {
  const { collected } = source;
  return {
    ofFirm: (firm) => joined(
      storedRounds(source, sql`stored.supplier_party_id = ${firm}`),
      collected === null ? null : collectedRounds(collected, roundsBidBy(firm, collected), rosterOfFirm(firm), sql``),
    ),
    ofOrganization: (organization) => joined(
      storedRounds(source, sql`stored.organization_id = ${organization}`),
      collected === null
        ? null
        : collectedRounds(
            collected,
            sql`unnest(${collected.auctionAttemptIds}::bigint[])`,
            wholeRoster(),
            sql` and purchaser.organization_id = ${organization}`,
          ),
    ),
  };
}

function joined(stored: SQL, collected: SQL | null): SQL {
  return collected === null ? sql`(${stored})` : sql`(${stored} union all ${collected})`;
}

/** build의 줄이다. core에서 읽을 공고는 여기서 뺀다 — 한 공고는 한쪽에서만 나온다. */
function storedRounds(source: FirmRoundSource, condition: SQL): SQL {
  const notCollected = source.collected === null
    ? sql``
    : sql` and stored.auction_attempt_id <> all(${source.collected.auctionAttemptIds}::bigint[])`;
  return sql`select ${STORED_COLUMNS} from mart.firm_round_entry stored
               where stored.build_id = ${source.buildId}::bigint and ${condition}${notCollected}`;
}

/** 수집한 공고 가운데 이 업체가 투찰한 것이다. 업체와 개찰 시각의 색인으로 최근 투찰만 훑는다. 개찰 시각을 아는 공고가 없으면 비교가 null이라 빈 결과다. */
function roundsBidBy(firm: SQL, collected: CollectedFirmRounds): SQL {
  return sql`(select distinct bid.auction_attempt_id from core.bid_submission bid
               where bid.supplier_party_id = ${firm} and bid.opened_at >= ${collected.openedFrom}::timestamptz
                 and bid.auction_attempt_id = any(${collected.auctionAttemptIds}::bigint[]))`;
}

/**
 * 업체마다 대표 투찰 하나를 고른다. 대표 투찰의 순서는 빌더의 규칙이고 까닭도 빌더(`firm_round.py`)가 적는다. `latest`와 `award`가 있는 자리에서만 쓴다.
 */
function representativeBids(only: SQL): SQL {
  return sql`(
            select distinct on (submission.supplier_party_id)
                   submission.supplier_party_id, submission.bid_rate, nullif(btrim(submission.supplier_label), '') as supplier_label,
                   count(*) over (partition by submission.supplier_party_id) as submission_count
              from core.bid_submission submission
             where submission.auction_revision_id = latest.auction_revision_id and submission.opened_at = latest.opened_at${only}
             order by submission.supplier_party_id,
                      (submission.supplier_party_id = award.supplier_party_id
                       and submission.roster_ordinal = award.awarded_roster_ordinal) desc nulls last,
                      submission.rank asc nulls last, submission.roster_ordinal
          )`;
}

/** 공고 하나의 명단 전체다. 참여 업체 수는 고른 줄의 수다. */
function wholeRoster(): SQL {
  return sql`select chosen.*, count(*) over () as roster_size from ${representativeBids(sql``)} chosen`;
}

/** 공고 하나의 명단에서 이 업체의 줄이다. 업체 하나를 보려고 명단 전체를 정렬하지 않는다. 참여 업체 수는 그 열을 쓰는 조회에서만 센다. */
function rosterOfFirm(firm: SQL): SQL {
  return sql`select chosen.*,
               (select count(distinct everyone.supplier_party_id) from core.bid_submission everyone
                 where everyone.auction_revision_id = latest.auction_revision_id and everyone.opened_at = latest.opened_at) as roster_size
          from ${representativeBids(sql` and submission.supplier_party_id = ${firm}`)} chosen`;
}

/** 공고마다 최신 개정본의 명단을 빌더와 같은 줄로 옮긴다. 결과의 다섯 갈래와 싣지 않는 회차는 모두 빌더의 규칙이다. */
function collectedRounds(collected: CollectedFirmRounds, keys: SQL, roster: SQL, condition: SQL): SQL {
  const through = sql`${collected.openedThrough}::timestamptz`;
  return sql`
    select picked.supplier_party_id, latest.opened_at, key.auction_attempt_id, purchaser.organization_id, ${codeValueOf("award_method")}, latest.floor_rate,
           (select case when count(*) = 1 then min(link.code_value_id) end from core.auction_revision_code_value link
             where link.auction_revision_id = latest.auction_revision_id and link.role = 'item'),
           picked.roster_size::integer, picked.submission_count::integer,
           ${baseRelativeRate(sql`picked.bid_rate`, plausibleBidRate(sql`picked.bid_rate`))}, ${baseRelativeRate(sql`latest.floor_rate`)},
           ${baseRelativeRate(sql`award.awarded_rate`, plausibleBidRate(sql`award.awarded_rate`))},
           (case when award.supplier_party_id = picked.supplier_party_id then 'awarded'
                 when award.supplier_party_id is null then 'not-awarded'
                 when latest.floor_rate is null or (latest.planned_amount > 0) is not true then 'unknown'
                 when picked.bid_rate < latest.floor_rate then 'below-floor'
                 else 'above-floor' end)::varchar,
           award.supplier_party_id, picked.supplier_label
      from ${keys} key(auction_attempt_id)
      cross join ${latestRevisionOf(sql`key.auction_attempt_id`)}
      join core.auction_organization purchaser on purchaser.auction_revision_id = latest.auction_revision_id and purchaser.role = 'purchaser'
      left join core.award_decision award on award.auction_revision_id = latest.auction_revision_id
      cross join lateral (${roster}) picked
     where latest.opened_at <= ${through}
       and (latest.opened_at at time zone 'Asia/Seoul')::date
           > ((${through} at time zone 'Asia/Seoul')::date - interval '${ROW_PERIOD_MONTHS} months')::date
       and (${openedImplausiblyLate}) is not true${condition}`;
}
