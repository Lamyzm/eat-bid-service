/**
 * @module 책임: 계정 자리와 공고의 참가제한지역을 읽는 저장소를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0155). 저장소를 `platform`이 아니라 여기서 만드는
 * 까닭은 자리 규칙의 배선이 이 폴더와 함께 바뀌기 때문이다(ADR 0131 결정 2).
 */
import { Global, Module, type DynamicModule } from "@nestjs/common";

import { DATABASE } from "../../../../platform/database/database.tokens";
import type { Database } from "../../../../platform/database/managed-database";
import type { NoticeSeatReader } from "./application/notice-seat-reader";
import { DrizzleNoticeSeatReader } from "./infrastructure/drizzle/drizzle-notice-seat-reader";

export const NOTICE_SEAT_READER = Symbol("NOTICE_SEAT_READER");

/** 시험은 DB 없이 자리를 정하려고 대역을 넘긴다. 다른 모듈이 정적으로 불러오는 `EntitlementModule`에는 그 값을 넘길 자리가 없어 전역으로 둔다. */
@Global()
@Module({})
export class NoticeSeatsModule {
  static forRuntime(runtime: { readonly reader?: NoticeSeatReader }): DynamicModule {
    return {
      module: NoticeSeatsModule,
      providers: [{
        provide: NOTICE_SEAT_READER,
        inject: [DATABASE],
        useFactory: (database: Database): NoticeSeatReader => runtime.reader ?? new DrizzleNoticeSeatReader(database),
      }],
      exports: [NOTICE_SEAT_READER],
    };
  }
}
