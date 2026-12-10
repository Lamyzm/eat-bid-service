/**
 * @module 책임: 운영용 읽기 면(수집 관제)의 use case와 HTTP controller를 주입 토큰에 연결하는 Nest 조립만 담당한다(c4 Operations, ADR 0092).
 *
 * 고객 기능 모듈(procurement·account)과 나눈 이유는 바뀌는 까닭이 달라서다. 이 모듈은 수집기·감시 평가기가 남긴 원장의 꼴을 따라
 * 바뀌고, 고객 응답과 섞이지 않는다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import { COLLECTION_MONITOR_READER } from "../../platform/database/database.tokens";
import type { CollectionMonitorReader } from "./application/collection-monitor-reader";
import { ReadCollectionMonitor } from "./application/read-collection-monitor";
import { OperatorCollectionMonitorController } from "./presentation/http/operator-collection-monitor.controller";

@Module({
  controllers: [OperatorCollectionMonitorController],
  providers: [
    {
      // 원장 읽기뿐이라 쓰기 transaction을 열지 않는다. 연결은 전역 DB 모듈 밖에 보이지 않아 reader 토큰을 받는다.
      provide: ReadCollectionMonitor,
      inject: [COLLECTION_MONITOR_READER, CLOCK],
      useFactory: (reader: CollectionMonitorReader, clock: Clock) => new ReadCollectionMonitor(reader, clock),
    },
  ],
})
export class OperationsModule {}
