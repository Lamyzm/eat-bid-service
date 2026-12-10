/**
 * @module 책임: 운영자 확인 대상 use case와 HTTP controller를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0090 결정 8).
 *
 * 학습 맞춤 조립과 나눈 이유는 바뀌는 까닭이 달라서다. 확인 대상은 영업 상담의 수명을 따르고 손님 값 계산과 무관하다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import { DATABASE_CONNECTION, REGISTERED_BUSINESS_READER, UNIT_OF_WORK } from "../../platform/database/database.tokens";
import type { ManagedDatabase } from "../../platform/database/managed-database";
import type { UnitOfWork } from "../../platform/database/unit-of-work";
import type { BusinessNumberSupplierReader } from "../account/application/registered-business-reader";
import { AdministerValueCheck } from "./application/administer-value-check";
import { ReadValueCheckScore } from "./application/read-value-check-score";
import { DrizzleValueCheckScoreReader } from "./infrastructure/drizzle/drizzle-value-check-score-reader";
import { DrizzleValueCheckStore } from "./infrastructure/drizzle/drizzle-value-check-store";
import { OperatorValueCheckController } from "./presentation/http/operator-value-check.controller";

@Module({
  controllers: [OperatorValueCheckController],
  providers: [
    {
      // 번호 대조와 확인 대상 쓰기를 한 쓰기 transaction에서 한다. 등록 reader 구현이 번호 대조 port도 구현한다(같은 대조 규칙 하나).
      provide: AdministerValueCheck,
      inject: [UNIT_OF_WORK, REGISTERED_BUSINESS_READER, CLOCK],
      useFactory: (unitOfWork: UnitOfWork, suppliers: BusinessNumberSupplierReader, clock: Clock) =>
        new AdministerValueCheck(unitOfWork, suppliers, new DrizzleValueCheckStore(), clock),
    },
    {
      // 성적은 mart 읽기 하나다. 쓰기 transaction을 열지 않는다(#444).
      provide: ReadValueCheckScore,
      inject: [DATABASE_CONNECTION, CLOCK],
      useFactory: (connection: ManagedDatabase, clock: Clock) =>
        new ReadValueCheckScore(new DrizzleValueCheckScoreReader(connection.database), clock),
    },
  ],
})
export class ValueCheckModule {}
