/**
 * @module 책임: 운영자 학습 맞춤 스위치·학습 업체 정하기·연결 계정 use case와 HTTP controller를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0076 결정 7, ADR 0089 결정 3·4).
 *
 * 조달 모듈 조립과 나눈 이유는 바뀌는 까닭이 달라서다. 스위치는 운영자 도구의 수명을 따르고 손님 화면에 열리지 않는다. 넣을 공고가
 * 학습 맞춤 값을 고르는 결정은 오늘 투찰 use case가 쓰므로 조달 모듈이 소유한다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import {
  LEARNED_PICK_DESIGNATION_STORE,
  LEARNED_PICK_SWITCH_STORE,
  NUMBER_LINK_STORE,
  REGISTERED_BUSINESS_READER,
  UNIT_OF_WORK,
} from "../../platform/database/database.tokens";
import type { UnitOfWork } from "../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../account/application/registered-business-reader";
import { AccountLearnedFirmReader } from "./application/account-learned-firm";
import { AdministerLearnedPickSwitch } from "./application/administer-learned-pick-switch";
import { AdministerNumberLink } from "./application/administer-number-link";
import { DesignateLearnedFirm } from "./application/designate-learned-firm";
import type { LearnedPickDesignationStore } from "./application/learned-pick-designation-store";
import type { LearnedPickSwitchStore } from "./application/learned-pick-switch-store";
import type { FirmDescriber, NumberLinkStore } from "./application/number-link-store";
import { OperatorLearnedPickController } from "./presentation/http/operator-learned-pick.controller";
import { OperatorNumberLinkController } from "./presentation/http/operator-number-link.controller";

@Module({
  controllers: [OperatorLearnedPickController, OperatorNumberLinkController],
  providers: [
    {
      // 등록 연결 대조와 스위치 쓰기를 한 쓰기 transaction에서 한다.
      provide: AdministerLearnedPickSwitch,
      inject: [UNIT_OF_WORK, REGISTERED_BUSINESS_READER, LEARNED_PICK_SWITCH_STORE, CLOCK],
      useFactory: (unitOfWork: UnitOfWork, businesses: RegisteredBusinessReader, switches: LearnedPickSwitchStore, clock: Clock) =>
        new AdministerLearnedPickSwitch(unitOfWork, businesses, switches, clock),
    },
    {
      provide: AccountLearnedFirmReader,
      inject: [REGISTERED_BUSINESS_READER, NUMBER_LINK_STORE, LEARNED_PICK_DESIGNATION_STORE],
      useFactory: (businesses: RegisteredBusinessReader, links: NumberLinkStore, designations: LearnedPickDesignationStore) =>
        new AccountLearnedFirmReader(businesses, links, designations),
    },
    {
      // 등록 대조·연결 계정 확인·지정 쓰기를 한 쓰기 transaction에서 한다.
      provide: DesignateLearnedFirm,
      inject: [UNIT_OF_WORK, AccountLearnedFirmReader, LEARNED_PICK_DESIGNATION_STORE, LEARNED_PICK_SWITCH_STORE, CLOCK],
      useFactory: (
        unitOfWork: UnitOfWork,
        accounts: AccountLearnedFirmReader,
        designations: LearnedPickDesignationStore,
        workspaces: LearnedPickSwitchStore,
        clock: Clock,
      ) => new DesignateLearnedFirm(unitOfWork, accounts, designations, workspaces, clock),
    },
    {
      // 연결 결정과 그 결정이 닫는 학습 지정을 번호 잠금 아래 한 transaction에서 쓴다.
      provide: AdministerNumberLink,
      inject: [UNIT_OF_WORK, NUMBER_LINK_STORE, LEARNED_PICK_DESIGNATION_STORE, AccountLearnedFirmReader, CLOCK],
      useFactory: (
        unitOfWork: UnitOfWork,
        links: NumberLinkStore & FirmDescriber,
        designations: LearnedPickDesignationStore,
        accounts: AccountLearnedFirmReader,
        clock: Clock,
      ) => new AdministerNumberLink(unitOfWork, links, designations, accounts, links, clock),
    },
  ],
})
export class LearnedPickModule {}
