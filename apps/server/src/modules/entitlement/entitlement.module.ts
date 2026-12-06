/**
 * @module 책임: 시장 자리 운영자 use case·HTTP controller와, 금액 화면이 묻는 공고 배정 판정을 저장소 port·시계와 함께 Nest에
 * 조립한다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import { MARKET_SEAT_ADMIN_STORE, SEAT_ASSIGNMENT_STORE } from "../../platform/database/database.tokens";
import { AdministerMarketSeats } from "./application/administer-market-seats";
import { AssignAuctionAmount } from "./application/assign-auction-amount";
import { CheckAuctionAmountAccess } from "./application/auction-amount-access";
import type { MarketSeatAdminStore } from "./application/market-seat-admin-store";
import type { SeatAssignmentStore } from "./application/seat-assignment-store";
import { OperatorMarketSeatController } from "./presentation/http/operator-market-seat.controller";

@Module({
  controllers: [OperatorMarketSeatController],
  providers: [
    {
      provide: AdministerMarketSeats,
      inject: [MARKET_SEAT_ADMIN_STORE, CLOCK],
      useFactory: (store: MarketSeatAdminStore, clock: Clock) => new AdministerMarketSeats(store, clock),
    },
    {
      provide: AssignAuctionAmount,
      inject: [SEAT_ASSIGNMENT_STORE, CLOCK],
      useFactory: (store: SeatAssignmentStore, clock: Clock) => new AssignAuctionAmount(store, clock),
    },
    {
      provide: CheckAuctionAmountAccess,
      inject: [SEAT_ASSIGNMENT_STORE, AssignAuctionAmount, CLOCK],
      useFactory: (store: SeatAssignmentStore, assign: AssignAuctionAmount, clock: Clock) =>
        new CheckAuctionAmountAccess(store, assign, clock),
    },
  ],
  // 금액을 내는 procurement 화면이 배정 판정 하나만 받는다. 배정 쓰기 자체(`AssignAuctionAmount`)는 내보내지 않는다.
  exports: [CheckAuctionAmountAccess],
})
export class EntitlementModule {}
