/**
 * @module 책임: 계정의 지난 eatbid 값 계산과 받은 번호 읽기를 만들어 내보내는 Nest 조립만 담당한다(ADR 0148 결정 9, #1571). 홈·결과·공고 상세와 개찰일 화면이
 * 서로 다른 모듈이라, 계산한 값을 보관하는 자리가 둘이 되지 않게 여기서 한 번 만든다.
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
import { DrizzleTicketStore } from "./infrastructure/drizzle/drizzle-ticket-store";

@Module({
  providers: [{
    provide: AccountReplayValues,
    inject: [REPLAY_VALUE_READER, READ_SNAPSHOT, REGISTERED_BUSINESS_READER, CLOCK, ENVIRONMENT],
    // 스위치가 꺼져 있으면 번호도 공고 사실도 읽지 않는다.
    useFactory: (replay: ReplayValueReader, snapshot: UnitOfWork, businesses: RegisteredBusinessReader, clock: Clock, environment: Environment) => {
      if (!environment.valueSplitEnabled) return new AccountReplayValues(replay);
      const tickets = new DrizzleTicketStore();
      const past = new CachedPastSplits(new ComputedPastSplits(snapshot, new DrizzlePastNoticeReader(), tickets), clock);
      return new AccountReplayValues(replay, { snapshot, businesses, tickets, past, clock });
    },
  }, {
    provide: ReceivedValues,
    inject: [REGISTERED_BUSINESS_READER, ENVIRONMENT],
    useFactory: (businesses: RegisteredBusinessReader, environment: Environment) =>
      new ReceivedValues(environment.valueSplitEnabled ? { businesses, tickets: new DrizzleTicketStore() } : null),
  }],
  exports: [AccountReplayValues, ReceivedValues],
})
export class PastValuesModule {}
