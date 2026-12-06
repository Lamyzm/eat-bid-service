/**
 * @module 책임: 운영자 학습 맞춤 스위치 use case와 HTTP controller를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0076 결정 7).
 *
 * 조달 모듈 조립과 나눈 이유는 바뀌는 까닭이 달라서다. 스위치는 운영자 도구의 수명을 따르고 손님 화면에 열리지 않는다. 넣을 공고가
 * 학습 맞춤 값을 고르는 결정은 오늘 투찰 use case가 쓰므로 조달 모듈이 소유한다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import { LEARNED_PICK_SWITCH_STORE, REGISTERED_BUSINESS_READER, UNIT_OF_WORK } from "../../platform/database/database.tokens";
import type { UnitOfWork } from "../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../account/application/registered-business-reader";
import { AdministerLearnedPickSwitch } from "./application/administer-learned-pick-switch";
import type { LearnedPickSwitchStore } from "./application/learned-pick-switch-store";
import { OperatorLearnedPickController } from "./presentation/http/operator-learned-pick.controller";

@Module({
  controllers: [OperatorLearnedPickController],
  providers: [
    {
      // 등록 연결 대조와 스위치 쓰기를 한 쓰기 transaction에서 한다.
      provide: AdministerLearnedPickSwitch,
      inject: [UNIT_OF_WORK, REGISTERED_BUSINESS_READER, LEARNED_PICK_SWITCH_STORE, CLOCK],
      useFactory: (unitOfWork: UnitOfWork, businesses: RegisteredBusinessReader, switches: LearnedPickSwitchStore, clock: Clock) =>
        new AdministerLearnedPickSwitch(unitOfWork, businesses, switches, clock),
    },
  ],
})
export class LearnedPickModule {}
