/**
 * @module 책임: 운영자 업체 검색·최근 본 업체 use case와 HTTP controller를 주입 토큰에 연결하는 Nest 조립만 담당한다(#251).
 *
 * 조달 모듈 조립과 나눈 이유는 바뀌는 까닭이 달라서다. 이쪽은 운영자 도구의 수명을 따르고, 손님 화면을 여는 날에도 운영자 전용으로
 * 남는다. 둘러보기 계산 자체는 오늘 투찰 use case 안에 있어 조달 모듈이 소유한다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import { OPERATOR_FIRM_READER, OPERATOR_RECENT_FIRM_STORE } from "../../platform/database/database.tokens";
import type { OperatorFirmReader } from "./application/operator-firm-reader";
import { ListOperatorRecentFirms, RecordOperatorRecentFirm, SearchOperatorFirms } from "./application/operator-firms";
import type { OperatorRecentFirmStore } from "./application/operator-recent-firm-store";
import { OperatorFirmController } from "./presentation/http/operator-firm.controller";

@Module({
  controllers: [OperatorFirmController],
  providers: [
    {
      provide: SearchOperatorFirms,
      inject: [OPERATOR_FIRM_READER, CLOCK],
      useFactory: (reader: OperatorFirmReader, clock: Clock) => new SearchOperatorFirms(reader, clock),
    },
    {
      provide: ListOperatorRecentFirms,
      inject: [OPERATOR_RECENT_FIRM_STORE],
      useFactory: (store: OperatorRecentFirmStore) => new ListOperatorRecentFirms(store),
    },
    {
      provide: RecordOperatorRecentFirm,
      inject: [OPERATOR_RECENT_FIRM_STORE, CLOCK],
      useFactory: (store: OperatorRecentFirmStore, clock: Clock) => new RecordOperatorRecentFirm(store, clock),
    },
  ],
})
export class OperatorFirmModule {}
