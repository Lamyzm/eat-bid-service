/**
 * @module 책임: 개찰 하루 기능(개찰일 목록, 하루의 공유 사실, 내 값)의 HTTP controller, use case와 Drizzle adapter를 주입 토큰에 연결하는 Nest 조립만 담당한다(#1293).
 *
 * 이 폴더만 쓰는 adapter는 여기서 만든다 — 폴더를 지울 때 배선까지 함께 지워지게 하려는 것이다(ADR 0131 결정 2).
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import {
  AUCTION_LEDGER_READER,
  MY_AUCTION_LEDGER_READER,
  READ_SNAPSHOT,
  REGISTERED_BUSINESS_READER,
} from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { AuctionLedgerReader } from "../application/auction-ledger-reader";
import type { MyAuctionLedgerReader } from "../application/my-auction-ledger-reader";
import { AccountReplayValues } from "../shared/value-split/application/account-replay-values";
import { PastValuesModule } from "../shared/value-split/past-values.module";
import { GetMyOpeningDay } from "./application/get-my-opening-day";
import { GetOpeningDay } from "./application/get-opening-day";
import { ListMyOpeningDays } from "./application/list-my-opening-days";
import { ListOpeningDays } from "./application/list-opening-days";
import { DrizzleOpeningDayListReader } from "./infrastructure/drizzle/drizzle-opening-day-list-reader";
import { DrizzleOpeningDayReader } from "./infrastructure/drizzle/drizzle-opening-day-reader";
import { DrizzleOwnSubmissionReader } from "./infrastructure/drizzle/drizzle-own-submission-reader";
import { MyOpeningDayController } from "./presentation/http/my-opening-day.controller";
import { OpeningDayController } from "./presentation/http/opening-day.controller";

@Module({
  imports: [PastValuesModule],
  controllers: [OpeningDayController, MyOpeningDayController],
  providers: [
    {
      provide: ListOpeningDays,
      inject: [READ_SNAPSHOT, CLOCK],
      useFactory: (snapshot: UnitOfWork, clock: Clock) => new ListOpeningDays(snapshot, new DrizzleOpeningDayListReader(), clock),
    },
    {
      provide: ListMyOpeningDays,
      inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, AUCTION_LEDGER_READER, CLOCK],
      useFactory: (snapshot: UnitOfWork, businesses: RegisteredBusinessReader, summary: AuctionLedgerReader, clock: Clock) =>
        new ListMyOpeningDays(snapshot, businesses, summary, new DrizzleOpeningDayListReader(), clock),
    },
    {
      provide: GetOpeningDay,
      inject: [READ_SNAPSHOT, CLOCK],
      useFactory: (snapshot: UnitOfWork, clock: Clock) => new GetOpeningDay(snapshot, new DrizzleOpeningDayReader(), clock),
    },
    {
      provide: GetMyOpeningDay,
      inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, AUCTION_LEDGER_READER, MY_AUCTION_LEDGER_READER, AccountReplayValues, CLOCK],
      useFactory: (
        snapshot: UnitOfWork,
        businesses: RegisteredBusinessReader,
        summary: AuctionLedgerReader,
        ledger: MyAuctionLedgerReader,
        replay: AccountReplayValues,
        clock: Clock,
      ) => new GetMyOpeningDay(snapshot, businesses, summary, ledger, new DrizzleOwnSubmissionReader(), replay, clock),
    },
  ],
})
export class OpeningDayModule {}
