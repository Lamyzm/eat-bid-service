/** @module 책임: 지역별 받을 수 기능의 controller, use case와 Drizzle 저장소를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0146). */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { READ_SNAPSHOT, UNIT_OF_WORK } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { AdministerAreaCapacities } from "./application/administer-area-capacities";
import { DrizzleAreaCapacityStore } from "./infrastructure/drizzle/drizzle-area-capacity-store";
import { OperatorAreaCapacityController } from "./presentation/http/operator-area-capacity.controller";

@Module({
  controllers: [OperatorAreaCapacityController],
  providers: [
    {
      provide: AdministerAreaCapacities,
      inject: [READ_SNAPSHOT, UNIT_OF_WORK, CLOCK],
      useFactory: (snapshot: UnitOfWork, unitOfWork: UnitOfWork, clock: Clock) =>
        new AdministerAreaCapacities(snapshot, unitOfWork, new DrizzleAreaCapacityStore(), clock),
    },
  ],
})
export class AreaCapacityModule {}
