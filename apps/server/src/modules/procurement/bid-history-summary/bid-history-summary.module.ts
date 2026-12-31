/**
 * @module 책임: 지난 1년 넣은 공고 요약 기능의 HTTP controller, use case와 Drizzle adapter를 주입 토큰에 연결하는 Nest 조립만 담당한다(#1325).
 *
 * adapter를 여기서 만드는 이유는 이 폴더를 지울 때 기능의 배선까지 함께 지워지게 하려는 것이다(ADR 0131 결정 2).
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { READ_SNAPSHOT, REGISTERED_BUSINESS_READER } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { SummarizeMyBidHistory } from "./application/summarize-my-bid-history";
import { DrizzleBidHistoryReader } from "./infrastructure/drizzle/drizzle-bid-history-reader";
import { BidHistorySummaryController } from "./presentation/http/bid-history-summary.controller";

@Module({
  controllers: [BidHistorySummaryController],
  providers: [
    {
      provide: SummarizeMyBidHistory,
      inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, CLOCK],
      useFactory: (snapshot: UnitOfWork, businesses: RegisteredBusinessReader, clock: Clock) =>
        new SummarizeMyBidHistory(snapshot, businesses, new DrizzleBidHistoryReader(), clock),
    },
  ],
  // 확장 패널의 오늘 넣을 공고가 같은 이력으로 처음 거름을 정한다(#1556).
  exports: [SummarizeMyBidHistory],
})
export class BidHistorySummaryModule {}
