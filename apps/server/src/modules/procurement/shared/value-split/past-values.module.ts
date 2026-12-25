/**
 * @module 책임: 계정의 지난 eatbid 값 계산과 배정 기록 읽기를 만들어 내보내는 Nest 조립만 담당한다(ADR 0142, #1416). 홈·결과·공고 상세와 개찰일 화면이 서로 다른
 * 모듈이라, 나눈 값을 보관하는 자리가 둘이 되지 않게 여기서 한 번 만든다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../../platform/clock/clock.module";
import { ENVIRONMENT } from "../../../../platform/config/config.module";
import type { Environment } from "../../../../platform/config/environment";
import { READ_SNAPSHOT, REGISTERED_BUSINESS_READER, REPLAY_VALUE_READER } from "../../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import type { ReplayValueReader } from "../../application/auction-ledger-replay";
import { AccountReplayValues } from "./application/account-replay-values";
import { ComputedPastSplits } from "./application/past-splits";
import { ReceivedValues } from "./application/received-values";
import { CachedPastSplits } from "./infrastructure/caching/cached-past-splits";
import { DrizzlePastNoticeReader } from "./infrastructure/drizzle/drizzle-past-notice-reader";
import { DrizzleValueSplitStore } from "./infrastructure/drizzle/drizzle-value-split-store";

@Module({
  providers: [{
    provide: AccountReplayValues,
    inject: [REPLAY_VALUE_READER, READ_SNAPSHOT, REGISTERED_BUSINESS_READER, CLOCK, ENVIRONMENT],
    // 스위치가 꺼져 있으면 배정 표도 공고 사실도 읽지 않는다(ADR 0142 결정 10).
    useFactory: (replay: ReplayValueReader, snapshot: UnitOfWork, businesses: RegisteredBusinessReader, clock: Clock, environment: Environment) =>
      new AccountReplayValues(replay, environment.valueSplitScope !== "off"
        ? {
          snapshot,
          businesses,
          store: new DrizzleValueSplitStore(),
          past: new CachedPastSplits(new ComputedPastSplits(snapshot, new DrizzlePastNoticeReader()), clock),
        }
        : null),
  }, {
    provide: ReceivedValues,
    inject: [REGISTERED_BUSINESS_READER, ENVIRONMENT],
    useFactory: (businesses: RegisteredBusinessReader, environment: Environment) =>
      new ReceivedValues(environment.valueSplitScope !== "off" ? { businesses, store: new DrizzleValueSplitStore() } : null),
  }],
  exports: [AccountReplayValues, ReceivedValues],
})
export class PastValuesModule {}
