/**
 * @module 책임: 운영 할 일 use case를 세 소유 모듈의 port(계정·운영 기록, 이용권, 넣을 지역)에 잇고 HTTP controller를 거는 Nest 조립만 담당한다(#701).
 *
 * 계정 모듈 조립과 나눈 이유는 이 use case만 procurement의 지역 판정 use case를 빌려 쓰기 때문이다. 계정 모듈이 지역 모듈을 통째로 들이지 않게 한다.
 */
import { Module } from "@nestjs/common";
import { maxOperatorTaskFirmCustomers, operatorTaskPageSize } from "@eatbid/contracts";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import { OPERATOR_TASK_READER, PASS_TASK_READER } from "../../platform/database/database.tokens";
import type { PassTaskReader } from "../entitlement/application/pass-task-reader";
import { AdministerBusinessAreas } from "../procurement/application/administer-business-areas";
import { BusinessAreaModule } from "../procurement/business-area.module";
import { ListOperatorTasks } from "./application/list-operator-tasks";
import type { OperatorTaskReader } from "./application/operator-task-reader";
import { OperatorTaskController } from "./presentation/http/operator-task.controller";

@Module({
  imports: [BusinessAreaModule],
  controllers: [OperatorTaskController],
  providers: [
    {
      provide: ListOperatorTasks,
      inject: [OPERATOR_TASK_READER, PASS_TASK_READER, AdministerBusinessAreas, CLOCK],
      useFactory: (tasks: OperatorTaskReader, passes: PassTaskReader, areas: AdministerBusinessAreas, clock: Clock) =>
        new ListOperatorTasks(tasks, passes, areas, clock, operatorTaskPageSize, maxOperatorTaskFirmCustomers),
    },
  ],
})
export class OperatorTaskModule {}
