/**
 * @module 책임: 공고 품목 칸 기능의 HTTP controller, use case와 Drizzle adapter를 주입 토큰에 연결하는 Nest 조립만 담당한다(#499).
 *
 * adapter를 여기서 만드는 이유는 이 폴더를 지울 때 기능의 배선까지 함께 지워지게 하려는 것이다(ADR 0131 결정 2).
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { DATABASE } from "../../../platform/database/database.tokens";
import type { Database } from "../../../platform/database/managed-database";
import { FindAuctionItemCells } from "./application/find-auction-item-cells";
import { DrizzleItemCellReader } from "./infrastructure/drizzle/drizzle-item-cell-reader";
import { AuctionItemCellsController } from "./presentation/http/auction-item-cells.controller";

@Module({
  controllers: [AuctionItemCellsController],
  providers: [
    {
      // 기준 달은 공고의 개찰 달이고, 개찰 시각을 모를 때만 주입된 clock의 달을 쓴다(AGENTS 17).
      provide: FindAuctionItemCells,
      inject: [DATABASE, CLOCK],
      useFactory: (database: Database, clock: Clock) => new FindAuctionItemCells(new DrizzleItemCellReader(database), clock),
    },
  ],
})
export class AuctionItemCellsModule {}
