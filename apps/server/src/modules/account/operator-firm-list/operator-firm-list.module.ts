/** @module 책임: 운영자 업체 목록 기능의 controller, use case와 Drizzle 저장소를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0157). */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { ELIGIBILITY_AREA_READER, READ_SNAPSHOT, UNIT_OF_WORK } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { EligibilityAreaReader } from "../../procurement/application/eligibility-area-reader";
import { OperatorSharedCustomers } from "../application/operator-shared-customers";
import { OperatorTaskModule } from "../operator-task.module";
import { ListedFirms } from "../shared/listed-firms/application/listed-firms";
import { ListedFirmsModule } from "../shared/listed-firms/listed-firms.module";
import { ReadFirmList } from "./application/read-firm-list";
import { SetFirmListRule } from "./application/set-firm-list-rule";
import { DrizzleFirmListRuleWriter } from "./infrastructure/drizzle/drizzle-firm-list-rule-writer";
import { OperatorFirmListController } from "./presentation/http/operator-firm-list.controller";

@Module({
  // 우리 고객을 정하는 use case를 업체 화면과 함께 쓴다.
  imports: [OperatorTaskModule, ListedFirmsModule],
  controllers: [OperatorFirmListController],
  providers: [
    {
      provide: ReadFirmList,
      inject: [READ_SNAPSHOT, ListedFirms, OperatorSharedCustomers, CLOCK],
      useFactory: (snapshot: UnitOfWork, firms: ListedFirms, customers: OperatorSharedCustomers, clock: Clock) =>
        new ReadFirmList(snapshot, firms, customers, clock),
    },
    {
      provide: SetFirmListRule,
      inject: [UNIT_OF_WORK, ELIGIBILITY_AREA_READER, CLOCK],
      useFactory: (unitOfWork: UnitOfWork, areas: EligibilityAreaReader, clock: Clock) =>
        new SetFirmListRule(unitOfWork, new DrizzleFirmListRuleWriter(), areas, clock),
    },
  ],
})
export class OperatorFirmListModule {}
