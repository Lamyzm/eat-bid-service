/**
 * @module 책임: 홈 전국 현황판의 두 읽기(지역별 건수, 시간순 목록)의 controller, use case와 Drizzle adapter를 주입 토큰에 연결하는 Nest 조립만 담당한다(#1182).
 *
 * adapter를 여기서 만드는 이유는 이 폴더를 지울 때 기능의 배선까지 함께 지워지게 하려는 것이다(ADR 0131 결정 2).
 */
import { Module } from "@nestjs/common";
import { intakeFeedGroupRows, intakeFeedPageInstants, intakeFeedPreviewRows } from "@eatbid/contracts";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { DATABASE } from "../../../platform/database/database.tokens";
import type { Database } from "../../../platform/database/managed-database";
import { ReadNationalFeed } from "./application/read-national-feed";
import { ReadNationalRegionCounts } from "./application/read-region-counts";
import { DrizzleNationalBoardReader } from "./infrastructure/drizzle/drizzle-national-board-reader";
import { NationalFeedController } from "./presentation/http/national-feed.controller";
import { NationalRegionsController } from "./presentation/http/national-regions.controller";

@Module({
  controllers: [NationalRegionsController, NationalFeedController],
  providers: [
    {
      provide: ReadNationalRegionCounts,
      inject: [DATABASE, CLOCK],
      useFactory: (database: Database, clock: Clock) => new ReadNationalRegionCounts(new DrizzleNationalBoardReader(database), clock),
    },
    {
      // 쪽 크기는 계약 상수라 응답 schema의 상한과 어긋나지 않는다.
      provide: ReadNationalFeed,
      inject: [DATABASE, CLOCK],
      useFactory: (database: Database, clock: Clock) =>
        new ReadNationalFeed(new DrizzleNationalBoardReader(database), clock, {
          instants: intakeFeedPageInstants,
          rowsPerGroup: intakeFeedPreviewRows,
          groupRows: intakeFeedGroupRows,
        }),
    },
  ],
})
export class NationalBoardModule {}
