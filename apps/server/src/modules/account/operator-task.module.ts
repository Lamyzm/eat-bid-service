/**
 * @module 책임: 운영 할 일과 함께 넣은 고객 use case를 소유 모듈의 port(계정·운영 기록, 이용권, 넣을 지역, 공고 집합)에 잇고 HTTP controller를 거는
 * Nest 조립만 담당한다(#701, #707).
 *
 * 계정 모듈 조립과 나눈 이유는 이 use case들만 procurement의 지역 판정 use case를 빌려 쓰기 때문이다. 계정 모듈이 지역 모듈을 통째로 들이지 않게 한다.
 */
import { Module } from "@nestjs/common";
import { maxOperatorSharedCounterparts, maxOperatorTaskFirmCustomers, operatorTaskPageSize } from "@eatbid/contracts";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import { OPERATOR_TASK_READER, PASS_TASK_READER, SHARED_CUSTOMER_READER } from "../../platform/database/database.tokens";
import type { PassTaskReader } from "../entitlement/application/pass-task-reader";
import { AdministerBusinessAreas } from "../procurement/application/administer-business-areas";
import type { SharedCustomerReader } from "../procurement/application/shared-customer-reader";
import { BusinessAreaModule } from "../procurement/business-area.module";
import { ListOperatorTasks } from "./application/list-operator-tasks";
import { OperatorSharedCustomers } from "./application/operator-shared-customers";
import type { OperatorTaskReader } from "./application/operator-task-reader";
import { OperatorSharedCustomerController } from "./presentation/http/operator-shared-customer.controller";
import { OperatorTaskController } from "./presentation/http/operator-task.controller";

@Module({
  imports: [BusinessAreaModule],
  controllers: [OperatorTaskController, OperatorSharedCustomerController],
  providers: [
    {
      provide: OperatorSharedCustomers,
      inject: [SHARED_CUSTOMER_READER, OPERATOR_TASK_READER, PASS_TASK_READER, CLOCK],
      useFactory: (shared: SharedCustomerReader, tasks: OperatorTaskReader, passes: PassTaskReader, clock: Clock) =>
        new OperatorSharedCustomers(shared, tasks, passes, clock, maxOperatorSharedCounterparts),
    },
    {
      provide: ListOperatorTasks,
      inject: [OPERATOR_TASK_READER, PASS_TASK_READER, AdministerBusinessAreas, OperatorSharedCustomers, CLOCK],
      useFactory: (
        tasks: OperatorTaskReader,
        passes: PassTaskReader,
        areas: AdministerBusinessAreas,
        shared: OperatorSharedCustomers,
        clock: Clock,
      ) => new ListOperatorTasks(tasks, passes, areas, shared, clock, operatorTaskPageSize, maxOperatorTaskFirmCustomers),
    },
  ],
})
export class OperatorTaskModule {}
