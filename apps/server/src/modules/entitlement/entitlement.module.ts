/**
 * @module 책임: 계정 이용권·시장 자리 운영자 use case·HTTP controller와, 금액 화면이 묻는 계정 이용권 판정을 저장소 port·시계와 함께
 * Nest에 조립한다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import {
  ACCOUNT_PASS_READER,
  ACCOUNT_PASS_STORE,
  MARKET_SEAT_ADMIN_STORE,
  NUMBER_LINK_STORE,
  READ_SNAPSHOT,
} from "../../platform/database/database.tokens";
import type { UnitOfWork } from "../../platform/database/unit-of-work";
import type { NumberLinkStore } from "../procurement/application/number-link-store";
import type { AccountPassReader, AccountPassStore } from "./application/account-pass-store";
import { AdministerAccountPasses } from "./application/administer-account-passes";
import { AdministerMarketSeats } from "./application/administer-market-seats";
import { CheckAuctionAmountAccess } from "./application/auction-amount-access";
import type { MarketSeatAdminStore } from "./application/market-seat-admin-store";
import { NumberLinkWaitReader } from "./infrastructure/number-link-wait-reader";
import { OperatorAccountPassController } from "./presentation/http/operator-account-pass.controller";
import { OperatorMarketSeatController } from "./presentation/http/operator-market-seat.controller";

@Module({
  controllers: [OperatorMarketSeatController, OperatorAccountPassController],
  providers: [
    {
      provide: AdministerAccountPasses,
      // 연결 계정을 기다리는 계정에는 발급·연장을 막는다(ADR 0089 결정 3). 그 판정은 번호 연결 규칙 하나를 따른다.
      inject: [ACCOUNT_PASS_STORE, READ_SNAPSHOT, NUMBER_LINK_STORE, CLOCK],
      useFactory: (store: AccountPassStore, snapshot: UnitOfWork, links: NumberLinkStore, clock: Clock) =>
        new AdministerAccountPasses(store, new NumberLinkWaitReader(snapshot, links), clock),
    },
    {
      provide: AdministerMarketSeats,
      inject: [MARKET_SEAT_ADMIN_STORE, CLOCK],
      useFactory: (store: MarketSeatAdminStore, clock: Clock) => new AdministerMarketSeats(store, clock),
    },
    {
      provide: CheckAuctionAmountAccess,
      inject: [ACCOUNT_PASS_READER, CLOCK],
      useFactory: (passes: AccountPassReader, clock: Clock) => new CheckAuctionAmountAccess(passes, clock),
    },
  ],
  // 금액을 내는 procurement 화면이 이용권 판정 하나만 받는다. 시장 자리 배정은 값 경로에서 빠졌다(ADR 0089 결정 3).
  exports: [CheckAuctionAmountAccess],
})
export class EntitlementModule {}
