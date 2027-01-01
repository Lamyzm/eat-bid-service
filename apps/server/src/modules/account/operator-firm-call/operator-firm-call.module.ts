/** @module 책임: 업체 통화 기능의 controller와 use case를 저장소, 업체 줄, 우리 고객 판정에 잇는 Nest 조립만 담당한다(ADR 0158). */
import { Module } from "@nestjs/common";
import { maxOperatorCallListFirms } from "@eatbid/contracts";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { OPERATOR_TASK_READER, READ_SNAPSHOT, UNIT_OF_WORK } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { FirmPeriodReader } from "../../procurement/shared/firm-period/application/firm-period-reader";
import { FIRM_PERIOD_READER, FirmPeriodModule } from "../../procurement/shared/firm-period/firm-period.module";
import { OperatorSharedCustomers } from "../application/operator-shared-customers";
import type { OperatorTaskReader } from "../application/operator-task-reader";
import { OperatorTaskModule } from "../operator-task.module";
import { ListedFirms } from "../shared/listed-firms/application/listed-firms";
import { ListedFirmsModule } from "../shared/listed-firms/listed-firms.module";
import { EditCallList } from "./application/edit-call-list";
import { ReadCallFirms } from "./application/read-call-firms";
import { RunFirmCall } from "./application/run-firm-call";
import { SeatCustomers } from "./application/seat-customers";
import { DrizzleFirmCallReader } from "./infrastructure/drizzle/drizzle-firm-call-reader";
import { DrizzleFirmCallStore } from "./infrastructure/drizzle/drizzle-firm-call-store";
import { OperatorCallListController } from "./presentation/http/operator-call-list.controller";
import { OperatorFirmCallController } from "./presentation/http/operator-firm-call.controller";

// 상태가 없는 adapter라 use case들이 하나씩 나눠 쓴다.
const reader = new DrizzleFirmCallReader();
const store = new DrizzleFirmCallStore();

@Module({
  imports: [OperatorTaskModule, ListedFirmsModule, FirmPeriodModule],
  controllers: [OperatorCallListController, OperatorFirmCallController],
  providers: [
    {
      provide: SeatCustomers,
      inject: [READ_SNAPSHOT, FIRM_PERIOD_READER, OPERATOR_TASK_READER],
      useFactory: (snapshot: UnitOfWork, periods: FirmPeriodReader, customers: OperatorTaskReader) =>
        new SeatCustomers(snapshot, reader, periods, customers),
    },
    {
      provide: ReadCallFirms,
      inject: [READ_SNAPSHOT, ListedFirms, FIRM_PERIOD_READER, OperatorSharedCustomers, SeatCustomers, CLOCK],
      useFactory: (
        snapshot: UnitOfWork,
        firms: ListedFirms,
        periods: FirmPeriodReader,
        customers: OperatorSharedCustomers,
        seats: SeatCustomers,
        clock: Clock,
      ) => new ReadCallFirms(snapshot, reader, firms, periods, customers, seats, clock),
    },
    {
      provide: EditCallList,
      inject: [UNIT_OF_WORK, SeatCustomers, CLOCK],
      useFactory: (unitOfWork: UnitOfWork, seats: SeatCustomers, clock: Clock) =>
        new EditCallList(unitOfWork, reader, store, seats, clock, maxOperatorCallListFirms),
    },
    {
      provide: RunFirmCall,
      inject: [UNIT_OF_WORK, SeatCustomers, CLOCK],
      useFactory: (unitOfWork: UnitOfWork, seats: SeatCustomers, clock: Clock) =>
        new RunFirmCall(unitOfWork, reader, store, seats, clock, maxOperatorCallListFirms),
    },
  ],
})
export class OperatorFirmCallModule {}
