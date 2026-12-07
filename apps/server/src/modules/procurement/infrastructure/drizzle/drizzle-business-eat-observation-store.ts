/**
 * @module 책임: eaT 관측 저장 port를 `app.business_eat_observation`에 대한 upsert 한 번으로 구현한다. 같은 사업장·공고·판정·사유·금액이면
 * 줄을 늘리지 않고 마지막 관측 시각과 횟수만 고친다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { BusinessEatObservation, BusinessEatObservationStore } from "../../application/business-eat-observation-store";

export interface BusinessEatObservationDatabase {
  execute(query: SQL): Promise<unknown>;
}

export function businessEatObservationUpsert(observation: BusinessEatObservation): SQL {
  const observedAt = observation.observedAt.toString();
  const reason = observation.ability.able ? null : observation.ability.reason;
  // 동시에 두 탭이 같은 관측을 보내도 unique 제약이 한 줄로 모은다. 등록 표 FK가 workspace와 등록의 짝까지는 막지 않으므로,
  // 그 짝은 use case의 소유 판정이 이 문장 앞에서 확인한다.
  return sql`
    insert into app.business_eat_observation (
      workspace_id, registered_business_id, auction_attempt_id, bid_able, bid_limit_reason, submitted_amount,
      first_observed_at, last_observed_at
    )
    values (
      ${observation.workspaceId}::bigint, ${observation.registeredBusinessId}::bigint, ${observation.auctionAttemptId}::bigint,
      ${observation.ability.able}::boolean, ${reason}::text, ${observation.submittedAmount?.amount ?? null}::numeric,
      ${observedAt}::timestamptz, ${observedAt}::timestamptz
    )
    on conflict on constraint business_eat_observation_content_key do update
      set last_observed_at = greatest(app.business_eat_observation.last_observed_at, excluded.last_observed_at),
          first_observed_at = least(app.business_eat_observation.first_observed_at, excluded.first_observed_at),
          observed_count = app.business_eat_observation.observed_count + 1
  `;
}

export class DrizzleBusinessEatObservationStore implements BusinessEatObservationStore {
  constructor(private readonly database: BusinessEatObservationDatabase) {}

  async record(observation: BusinessEatObservation): Promise<void> {
    await this.database.execute(businessEatObservationUpsert(observation));
  }
}
