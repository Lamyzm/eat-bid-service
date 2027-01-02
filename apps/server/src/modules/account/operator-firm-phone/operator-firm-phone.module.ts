/** @module 책임: 업체 전화번호 기능의 controller, use case와 Drizzle 저장소를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0160). */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { UNIT_OF_WORK } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { ManageFirmPhones } from "./application/manage-firm-phones";
import { DrizzleFirmPhoneStore } from "./infrastructure/drizzle/drizzle-firm-phone-store";
import { OperatorFirmPhoneController } from "./presentation/http/operator-firm-phone.controller";

@Module({
  controllers: [OperatorFirmPhoneController],
  providers: [
    {
      provide: ManageFirmPhones,
      inject: [UNIT_OF_WORK, CLOCK],
      useFactory: (unitOfWork: UnitOfWork, clock: Clock) => new ManageFirmPhones(unitOfWork, new DrizzleFirmPhoneStore(), clock),
    },
  ],
})
export class OperatorFirmPhoneModule {}
