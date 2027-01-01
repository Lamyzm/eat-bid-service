/** @module 책임: 운영자 계정 자리 기능의 controller, use case와 Drizzle 저장소를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0152). */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import {
  ELIGIBILITY_AREA_READER,
  OPERATOR_TASK_READER,
  PASS_TASK_READER,
  READ_SNAPSHOT,
  UNIT_OF_WORK,
} from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { OperatorTaskReader } from "../../account/application/operator-task-reader";
import type { EligibilityAreaReader } from "../../procurement/application/eligibility-area-reader";
import type { PassTaskReader } from "../application/pass-task-reader";
import { AdministerAccountSeats } from "./application/administer-account-seats";
import { DrizzleAccountSeatStore } from "./infrastructure/drizzle/drizzle-account-seat-store";
import { OperatorAccountSeatController } from "./presentation/http/operator-account-seat.controller";

@Module({
  controllers: [OperatorAccountSeatController],
  providers: [
    {
      provide: AdministerAccountSeats,
      inject: [READ_SNAPSHOT, UNIT_OF_WORK, ELIGIBILITY_AREA_READER, OPERATOR_TASK_READER, PASS_TASK_READER, CLOCK],
      useFactory: (
        snapshot: UnitOfWork,
        unitOfWork: UnitOfWork,
        areas: EligibilityAreaReader,
        customers: OperatorTaskReader,
        passes: PassTaskReader,
        clock: Clock,
      ) => new AdministerAccountSeats(snapshot, unitOfWork, new DrizzleAccountSeatStore(), areas, customers, passes, clock),
    },
  ],
})
export class AccountSeatsModule {}
