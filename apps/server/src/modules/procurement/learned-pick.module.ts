/**
 * @module 책임: 운영자의 학습 업체 정하기·연결 계정 use case와 HTTP controller를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0089 결정 3·4).
 *
 * 조달 모듈 조립과 나눈 이유는 바뀌는 까닭이 달라서다. 지정·연결은 운영자 도구의 수명을 따르고 손님 화면에 열리지 않는다. 넣을 공고가
 * 학습 맞춤 값을 고르는 결정은 오늘 투찰 use case가 쓰므로 조달 모듈이 소유한다. 옛 업체별 스위치는 없다 — 값은 이용권만으로 나간다
 * (ADR 0090 결정 0·10).
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import {
  LEARNED_PICK_DESIGNATION_STORE,
  NUMBER_LINK_STORE,
  REGISTERED_BUSINESS_READER,
  UNIT_OF_WORK,
} from "../../platform/database/database.tokens";
import type { UnitOfWork } from "../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../account/application/registered-business-reader";
import { AccountLearnedFirmReader } from "./application/account-learned-firm";
import { AdministerNumberLink } from "./application/administer-number-link";
import { DesignateLearnedFirm } from "./application/designate-learned-firm";
import type { LearnedPickDesignationStore } from "./application/learned-pick-designation-store";
import type { NumberLinkStore } from "./application/number-link-store";
import { OperatorNumberLinkController } from "./presentation/http/operator-number-link.controller";
import { DrizzleNumberGroupReader } from "./shared/value-split/infrastructure/drizzle/drizzle-number-group-reader";

@Module({
  controllers: [OperatorNumberLinkController],
  providers: [
    {
      provide: AccountLearnedFirmReader,
      inject: [REGISTERED_BUSINESS_READER, LEARNED_PICK_DESIGNATION_STORE],
      useFactory: (businesses: RegisteredBusinessReader, designations: LearnedPickDesignationStore) =>
        new AccountLearnedFirmReader(businesses, designations),
    },
    {
      // 등록 대조와 지정 쓰기를 한 쓰기 transaction에서 한다.
      provide: DesignateLearnedFirm,
      inject: [UNIT_OF_WORK, AccountLearnedFirmReader, LEARNED_PICK_DESIGNATION_STORE, CLOCK],
      useFactory: (
        unitOfWork: UnitOfWork,
        accounts: AccountLearnedFirmReader,
        designations: LearnedPickDesignationStore,
        clock: Clock,
      ) => new DesignateLearnedFirm(unitOfWork, accounts, designations, clock),
    },
    {
      // 묶음을 정할 사실 읽기와 연결 결정 쓰기를 번호 잠금 아래 한 transaction에서 한다.
      provide: AdministerNumberLink,
      inject: [UNIT_OF_WORK, NUMBER_LINK_STORE, CLOCK],
      useFactory: (unitOfWork: UnitOfWork, links: NumberLinkStore, clock: Clock) =>
        new AdministerNumberLink(unitOfWork, links, new DrizzleNumberGroupReader(), clock),
    },
  ],
})
export class LearnedPickModule {}
