/**
 * @module 책임: build 뒤에 수집한 공고를 core에서 읽을 때 회차 요약과 업체 회차가 함께 쓰는 SQL 규칙을 소유한다(ADR 0140). 두 mart 빌더도 같은 규칙을
 * 한 곳씩에서 가져온다 — 최신 개정본은 `apps/dataplane/src/eatbid/mart/latest_revision.py`, 기초금액 대비로 옮기는 조건과 입력 오류로 빼는 상한은 같은
 * 폴더의 `plausibility.py`다.
 */
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../latest-revision-order";

/** 개찰이 공고보다 이만큼 넘게 뒤인 회차는 원천의 입력 오류로 보고 화면에서 뺀다. 빌더의 `plausibility.py`와 같은 값이다. */
const IMPLAUSIBLE_OPENING_GAP_DAYS = sql.raw("45");
/** 예정가격이 기초금액의 이 배수 밖이면 두 금액은 같은 것을 센 값이 아니라서 기초금액 기준 비율을 만들지 않는다. 역시 `plausibility.py`의 값이다. */
const COMPARABLE_PLANNED_TO_BASE = { min: sql.raw("0.5"), max: sql.raw("2") };
/** 사정률의 절댓값이 이 수 이상이면 원천이 다른 값을 적은 것이다. 옮긴 값이 열(`numeric(9,4)`)을 넘쳐 조회 전체가 실패하므로 값만 비운다. 역시 `plausibility.py`의 값이다. */
const PLAUSIBLE_BID_RATE_LIMIT = sql.raw("10000");

/** 공고 하나의 최신 개정본을 `latest`라는 별칭으로 찾는다. `cross join ${latestRevisionOf(…)}`로 쓴다. 아래 식들은 이 별칭을 읽는다. */
export function latestRevisionOf(auctionAttemptId: SQL): SQL {
  return sql`lateral (
    select revision.* from core.auction_revision revision
     where revision.auction_attempt_id = ${auctionAttemptId}
     order by ${latestRevisionOrder("revision")}
     limit 1
  ) latest`;
}

/** 개찰이 공고보다 상한을 넘어 뒤인 회차다. 공고 시각을 모르면 null이다. */
export const openedImplausiblyLate = sql`latest.opened_at > latest.announced_at + make_interval(days => ${IMPLAUSIBLE_OPENING_GAP_DAYS})`;

/** 원천이 투찰률로 적었다고 볼 수 있는 사정률이다. */
export function plausibleBidRate(rate: SQL): SQL {
  return sql`abs(${rate}) < ${PLAUSIBLE_BID_RATE_LIMIT}`;
}

/** 예정가격 분모의 비율을 기초금액 대비로 옮긴다. 두 금액을 견줄 수 없거나 `condition`이 아니면 null이다. */
export function baseRelativeRate(rate: SQL, condition: SQL = sql`true`): SQL {
  return sql`case when ${condition} and latest.planned_amount > 0 and latest.base_amount > 0
      and latest.planned_amount >= latest.base_amount * ${COMPARABLE_PLANNED_TO_BASE.min}
      and latest.planned_amount <= latest.base_amount * ${COMPARABLE_PLANNED_TO_BASE.max}
    then round(${rate} * latest.planned_amount / latest.base_amount, 4)::numeric(9, 4) end`;
}

/** 개정본의 역할마다 코드값은 하나다(빌더는 둘이면 표의 기본 키 위반으로 실패한다). 쓰지 않는 조회에서는 계산하지 않도록 join 대신 부분질의로 읽는다. */
export function codeValueOf(role: "award_method" | "location_sido" | "location_sigungu"): SQL {
  return sql`(select observed.code_value_id from core.auction_revision_code_value observed
               where observed.auction_revision_id = latest.auction_revision_id and observed.role = ${role} limit 1)`;
}
