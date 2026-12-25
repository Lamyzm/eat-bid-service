/** @module 책임: 운영자 칸 수 기능의 controller, use case와 Drizzle 저장소를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0146). */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { READ_SNAPSHOT, UNIT_OF_WORK } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { AdministerBusinessSlots } from "./application/administer-business-slots";
import { DrizzleBusinessSlotStore } from "./infrastructure/drizzle/drizzle-business-slot-store";
import { OperatorBusinessSlotsController } from "./presentation/http/operator-business-slots.controller";

@Module({
  controllers: [OperatorBusinessSlotsController],
  providers: [
    {
      provide: AdministerBusinessSlots,
      inject: [READ_SNAPSHOT, UNIT_OF_WORK, CLOCK],
      useFactory: (snapshot: UnitOfWork, unitOfWork: UnitOfWork, clock: Clock) =>
        new AdministerBusinessSlots(snapshot, unitOfWork, new DrizzleBusinessSlotStore(), clock),
    },
  ],
})
export class BusinessSlotsModule {}
