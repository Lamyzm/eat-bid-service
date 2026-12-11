/**
 * @module 책임: 계정 이용권·시장 자리 운영자 use case·HTTP controller와, 금액 화면이 묻는 계정 이용권 판정을 저장소 port·시계와 함께
 * Nest에 조립한다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import { ACCOUNT_PASS_READER, ACCOUNT_PASS_STORE, MARKET_SEAT_ADMIN_STORE } from "../../platform/database/database.tokens";
import type { AccountPassReader, AccountPassStore } from "./application/account-pass-store";
import { AdministerAccountPassSeats } from "./application/administer-account-pass-seats";
import { AdministerAccountPasses } from "./application/administer-account-passes";
import { AdministerMarketSeats } from "./application/administer-market-seats";
import { CheckAuctionAmountAccess } from "./application/auction-amount-access";
import type { MarketSeatAdminStore } from "./application/market-seat-admin-store";
import { OperatorAccountPassSeatController } from "./presentation/http/operator-account-pass-seat.controller";
import { OperatorAccountPassController } from "./presentation/http/operator-account-pass.controller";
import { OperatorMarketSeatController } from "./presentation/http/operator-market-seat.controller";

@Module({
  controllers: [OperatorMarketSeatController, OperatorAccountPassController, OperatorAccountPassSeatController],
  providers: [
    {
      provide: AdministerAccountPasses,
      // 같은 번호가 다른 계정에 있어도 발급·연장을 막지 않는다 — 운영자가 고객 화면에서 보고 조치한다(#473).
      inject: [ACCOUNT_PASS_STORE, CLOCK],
      useFactory: (store: AccountPassStore, clock: Clock) => new AdministerAccountPasses(store, clock),
    },
    {
      provide: AdministerAccountPassSeats,
      inject: [ACCOUNT_PASS_STORE, CLOCK],
      useFactory: (store: AccountPassStore, clock: Clock) => new AdministerAccountPassSeats(store, clock),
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
