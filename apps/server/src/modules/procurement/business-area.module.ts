/**
 * @module 책임: 운영자 사업장 지역 use case와 HTTP controller를 주입 토큰에 연결하는 Nest 조립만 담당한다(#482).
 *
 * 조달 모듈 조립과 나눈 이유는 바뀌는 까닭이 달라서다. 운영자 지역 쓰기는 운영자 도구의 수명을 따르고, 넣을 공고 목록이 지역을 읽는
 * 규칙(`BUSINESS_AREA_READER`)은 조달 모듈이 소유한다 — 이 모듈은 그 reader를 빌려 쓴 뒤의 판정만 운영자에게 보인다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import { BUSINESS_AREA_READER, UNIT_OF_WORK } from "../../platform/database/database.tokens";
import type { UnitOfWork } from "../../platform/database/unit-of-work";
import { AdministerBusinessAreas } from "./application/administer-business-areas";
import type { BusinessAreaReader } from "./application/business-area-reader";
import { DrizzleBusinessAreaStore } from "./infrastructure/drizzle/drizzle-business-area-store";
import { OperatorBusinessAreaController } from "./presentation/http/operator-business-area.controller";

@Module({
  controllers: [OperatorBusinessAreaController],
  providers: [
    {
      // 쓰기는 등록 잠금·체계 확인·교체를 한 transaction에서 하고, 읽기는 넣을 공고 목록과 같은 reader를 쓴다.
      provide: AdministerBusinessAreas,
      inject: [UNIT_OF_WORK, BUSINESS_AREA_READER, CLOCK],
      useFactory: (unitOfWork: UnitOfWork, reader: BusinessAreaReader, clock: Clock) =>
        new AdministerBusinessAreas(unitOfWork, new DrizzleBusinessAreaStore(), reader, clock),
    },
  ],
  // 운영 할 일의 `지역 정할 사업장` 묶음이 같은 판정을 빌려 쓴다(ADR 0094 결정 1).
  exports: [AdministerBusinessAreas],
})
export class BusinessAreaModule {}
