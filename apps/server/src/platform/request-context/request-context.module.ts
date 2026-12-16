/** @module 책임: 요청 하나의 상관관계 ID와 그 요청이 보낸 SQL 문장 수를 async 문맥으로 잇는 저장소를 소유한다. */
import { AsyncLocalStorage } from "node:async_hooks";
import { DynamicModule, Global, Module } from "@nestjs/common";

/**
 * 요청 하나가 서버 연결로 보낸 SQL 문장 수다(ADR 0123 결정 4). 운영 완료 로그와 PR 성능 검사가 같은 정의로 센다. 문장 본문·인자는
 * 담지 않는다 — 로그에 개인정보가 새는 길을 만들지 않는다.
 */
export class RequestStatementTally {
  private count = 0;

  record(): void {
    this.count += 1;
  }

  get statements(): number {
    return this.count;
  }
}

export interface RequestContext {
  readonly requestId: string;
  readonly sqlStatements: RequestStatementTally;
}

export class RequestContextStore {
  private readonly storage = new AsyncLocalStorage<RequestContext>();

  run<T>(context: RequestContext, callback: () => T): T {
    return this.storage.run(context, callback);
  }

  current(): RequestContext | undefined {
    return this.storage.getStore();
  }
}

@Global()
@Module({})
export class RequestContextModule {
  static forStore(store: RequestContextStore): DynamicModule {
    return {
      module: RequestContextModule,
      providers: [{ provide: RequestContextStore, useValue: store }],
      exports: [RequestContextStore],
    };
  }
}
