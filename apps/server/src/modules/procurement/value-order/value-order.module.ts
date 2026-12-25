/** @module 책임: 운영자 값 배정 순서 기능의 controller, use case와 Drizzle adapter를 주입 토큰에 연결하는 Nest 조립만 담당한다(#1395). */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { OPERATOR_TASK_READER, READ_SNAPSHOT } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { OperatorTaskReader } from "../../account/application/operator-task-reader";
import { GetValueOrderBoard } from "./application/get-value-order-board";
import { ListValueOrderNotices } from "./application/list-value-order-notices";
import { DrizzleValueOrderReader } from "./infrastructure/drizzle/drizzle-value-order-reader";
import { OperatorValueOrderController } from "./presentation/http/operator-value-order.controller";

const inject = [READ_SNAPSHOT, OPERATOR_TASK_READER, CLOCK];

@Module({
  controllers: [OperatorValueOrderController],
  providers: [
    {
      provide: GetValueOrderBoard,
      inject,
      useFactory: (snapshot: UnitOfWork, customers: OperatorTaskReader, clock: Clock) =>
        new GetValueOrderBoard(snapshot, new DrizzleValueOrderReader(), customers, clock),
    },
    {
      provide: ListValueOrderNotices,
      inject,
      useFactory: (snapshot: UnitOfWork, customers: OperatorTaskReader, clock: Clock) =>
        new ListValueOrderNotices(snapshot, new DrizzleValueOrderReader(), customers, clock),
    },
  ],
})
export class ValueOrderModule {}
