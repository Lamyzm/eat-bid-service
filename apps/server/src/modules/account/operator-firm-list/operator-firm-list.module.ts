/** @module 책임: 운영자 업체 목록 기능의 controller, use case와 Drizzle 저장소를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0157). */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { ELIGIBILITY_AREA_READER, READ_SNAPSHOT, UNIT_OF_WORK } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { EligibilityAreaReader } from "../../procurement/application/eligibility-area-reader";
import type { FirmPeriodReader } from "../../procurement/shared/firm-period/application/firm-period-reader";
import { FIRM_PERIOD_READER, FirmPeriodModule } from "../../procurement/shared/firm-period/firm-period.module";
import { OperatorSharedCustomers } from "../application/operator-shared-customers";
import { OperatorTaskModule } from "../operator-task.module";
import { ReadFirmList } from "./application/read-firm-list";
import { SetFirmListRule } from "./application/set-firm-list-rule";
import { DrizzleFirmListStore } from "./infrastructure/drizzle/drizzle-firm-list-store";
import { OperatorFirmListController } from "./presentation/http/operator-firm-list.controller";

@Module({
  // 우리 고객을 정하는 use case를 업체 화면과 함께 쓴다.
  imports: [OperatorTaskModule, FirmPeriodModule],
  controllers: [OperatorFirmListController],
  providers: [
    {
      provide: ReadFirmList,
      inject: [READ_SNAPSHOT, FIRM_PERIOD_READER, OperatorSharedCustomers, CLOCK],
      useFactory: (snapshot: UnitOfWork, periods: FirmPeriodReader, customers: OperatorSharedCustomers, clock: Clock) =>
        new ReadFirmList(snapshot, periods, new DrizzleFirmListStore(), customers, clock),
    },
    {
      provide: SetFirmListRule,
      inject: [UNIT_OF_WORK, ELIGIBILITY_AREA_READER, CLOCK],
      useFactory: (unitOfWork: UnitOfWork, areas: EligibilityAreaReader, clock: Clock) =>
        new SetFirmListRule(unitOfWork, new DrizzleFirmListStore(), areas, clock),
    },
  ],
})
export class OperatorFirmListModule {}
