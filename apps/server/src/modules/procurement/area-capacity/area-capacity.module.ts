/** @module 책임: 지역별 받을 수와 지역별 고객 사업장 기능의 controller, use case와 Drizzle adapter를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0146). */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { OPERATOR_TASK_READER, PASS_TASK_READER, READ_SNAPSHOT, UNIT_OF_WORK } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { OperatorTaskReader } from "../../account/application/operator-task-reader";
import type { PassTaskReader } from "../../entitlement/application/pass-task-reader";
import { AdministerAreaCapacities } from "./application/administer-area-capacities";
import { CountAreaCustomers } from "./application/count-area-customers";
import { DrizzleAreaCapacityStore } from "./infrastructure/drizzle/drizzle-area-capacity-store";
import { DrizzleAreaCustomerReader } from "./infrastructure/drizzle/drizzle-area-customer-reader";
import { OperatorAreaCapacityController } from "./presentation/http/operator-area-capacity.controller";
import { OperatorAreaCustomerController } from "./presentation/http/operator-area-customer.controller";

@Module({
  controllers: [OperatorAreaCapacityController, OperatorAreaCustomerController],
  providers: [
    {
      provide: AdministerAreaCapacities,
      inject: [READ_SNAPSHOT, UNIT_OF_WORK, CLOCK],
      useFactory: (snapshot: UnitOfWork, unitOfWork: UnitOfWork, clock: Clock) =>
        new AdministerAreaCapacities(snapshot, unitOfWork, new DrizzleAreaCapacityStore(), clock),
    },
    {
      provide: CountAreaCustomers,
      inject: [READ_SNAPSHOT, OPERATOR_TASK_READER, PASS_TASK_READER, CLOCK],
      useFactory: (snapshot: UnitOfWork, customers: OperatorTaskReader, passes: PassTaskReader, clock: Clock) =>
        new CountAreaCustomers(snapshot, new DrizzleAreaCustomerReader(), new DrizzleAreaCapacityStore(), customers, passes, clock),
    },
  ],
})
export class AreaCapacityModule {}
