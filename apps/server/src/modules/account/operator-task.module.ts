/**
 * @module 책임: 운영 할 일·함께 넣은 고객·업체 한 곳 운영 판 use case를 소유 모듈의 port(계정·운영 기록, 이용권, 넣을 지역, 공고 집합)에 잇고
 * HTTP controller를 거는 Nest 조립만 담당한다(#701, #707, #712).
 *
 * 계정 모듈 조립과 나눈 이유는 이 use case들만 procurement의 지역 판정 use case를 빌려 쓰기 때문이다. 계정 모듈이 지역 모듈을 통째로 들이지 않게 한다.
 * 업체 판도 여기 둔다 — 그 `우리 고객`이 함께 넣은 고객과 같은 세는 고객 판정에서 나온다.
 */
import { Module } from "@nestjs/common";
import { maxOperatorSharedCounterparts, maxOperatorTaskFirmCustomers, operatorTaskPageSize } from "@eatbid/contracts";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import {
  OPERATOR_FIRM_SALES_STORE,
  OPERATOR_TASK_READER,
  PASS_TASK_READER,
  SHARED_CUSTOMER_READER,
} from "../../platform/database/database.tokens";
import type { PassTaskReader } from "../entitlement/application/pass-task-reader";
import { AdministerBusinessAreas } from "../procurement/application/administer-business-areas";
import type { SharedCustomerReader } from "../procurement/application/shared-customer-reader";
import { BusinessAreaModule } from "../procurement/business-area.module";
import { ListOperatorTasks } from "./application/list-operator-tasks";
import { OperatorFirmSales, type OperatorFirmSalesStore } from "./application/operator-firm-sales";
import { OperatorFirmSharedCustomers } from "./application/operator-firm-shared-customers";
import { OperatorSharedCustomers } from "./application/operator-shared-customers";
import type { OperatorTaskReader } from "./application/operator-task-reader";
import { OperatorFirmSalesController } from "./presentation/http/operator-firm-sales.controller";
import { OperatorSharedCustomerController } from "./presentation/http/operator-shared-customer.controller";
import { OperatorTaskController } from "./presentation/http/operator-task.controller";

@Module({
  imports: [BusinessAreaModule],
  controllers: [OperatorTaskController, OperatorSharedCustomerController, OperatorFirmSalesController],
  providers: [
    {
      provide: OperatorSharedCustomers,
      inject: [SHARED_CUSTOMER_READER, OPERATOR_TASK_READER, PASS_TASK_READER, CLOCK],
      useFactory: (shared: SharedCustomerReader, tasks: OperatorTaskReader, passes: PassTaskReader, clock: Clock) =>
        new OperatorSharedCustomers(shared, tasks, passes, clock, maxOperatorSharedCounterparts),
    },
    {
      provide: OperatorFirmSharedCustomers,
      inject: [OperatorSharedCustomers, SHARED_CUSTOMER_READER, OPERATOR_TASK_READER, CLOCK],
      useFactory: (shared: OperatorSharedCustomers, reader: SharedCustomerReader, tasks: OperatorTaskReader, clock: Clock) =>
        new OperatorFirmSharedCustomers(shared, reader, tasks, clock, maxOperatorSharedCounterparts),
    },
    {
      provide: OperatorFirmSales,
      inject: [OPERATOR_FIRM_SALES_STORE, OperatorFirmSharedCustomers, CLOCK],
      useFactory: (store: OperatorFirmSalesStore, customers: OperatorFirmSharedCustomers, clock: Clock) =>
        new OperatorFirmSales(store, customers, clock),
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
  // 업체 목록(ADR 0157)이 우리 고객을 같은 판정으로 가르려고 쓴다.
  exports: [OperatorSharedCustomers],
})
export class OperatorTaskModule {}
