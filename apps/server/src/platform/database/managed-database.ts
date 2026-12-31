/**
 * @module 책임: PostgreSQL 연결 풀 하나의 생성과 종료를 소유하고 driver 타입을 이 경계 안에 가둔다.
 *
 * bootstrap이 이 handle을 먼저 만드는 이유: provider 인증 전송은 body parser보다 앞 slot에 서야 하는데,
 * 그 slot은 Nest DI 컨테이너가 생기기 전에 실행된다. 연결을 모듈 안에서만 만들면 인증이 자기 풀을 따로
 * 열게 되고, 그러면 종료 순서와 연결 상한이 두 벌이 된다.
 */
import type { OnApplicationShutdown } from "@nestjs/common";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { seconds, toMilliseconds } from "@eatbid/domain";

/**
 * 요청 하나가 DB에서 쓸 수 있는 가장 긴 시간이다(#337).
 *
 * 웹은 가장 무거운 조회도 15초에 포기하지만, 제한이 없으면 DB는 그 질의를 끝까지 돌린다. 2026-12-08 운영에서 32초짜리
 * 장부 조회가 새로고침마다 쌓였고, 풀 10개가 다 차면 화면 하나가 아니라 서버 전체가 멈춘다. 웹 최장 예산보다 조금 길게 둔다 —
 * 더 짧으면 평소 3초이던 화면이 매시 백업 직후 느려질 때 오류로 바뀐다. 이 값은 안전띠이고, 느린 조회는 조회 쪽에서 고친다.
 */
export const apiStatementTimeout = seconds(16);

/**
 * 풀을 닫을 때 남은 질의를 기다리는 상한이다(#1556).
 *
 * postgres.js 3.4는 연결을 시도하는 동안 `end()`를 부르고 그 연결이 거부되면 `end()`를 끝내지 않는다. 동시에 보낸 질의 가운데 하나가 먼저 실패해 503으로
 * 답한 요청 뒤에 서버를 내리면 프로세스가 강제 종료될 때까지 남는다. 이 단계에서는 요청 drain이 이미 끝나 있어, 남은 것은 응답이 나간 뒤의 질의뿐이다.
 * 남은 질의가 없으면 상한을 기다리지 않고 바로 닫는다.
 */
const databaseCloseLimit = seconds(5);

/** 서버 연결이 보낸 문장 하나다. 관측 hook에만 넘기며 로그에 쓰지 않는다. */
export interface ObservedStatement {
  readonly text: string;
  readonly parameters: readonly unknown[];
}

export interface ManagedDatabaseOptions {
  /**
   * drizzle이 문장을 보내기 직전에 호출자 async 문맥 안에서 동기로 부른다(`logQuery`). 그래서 요청 문맥(AsyncLocalStorage)으로
   * 요청별 문장 수를 셀 수 있다(ADR 0125 결정 4). drizzle을 거치지 않는 driver 직접 호출은 세지 않는다.
   */
  readonly onStatement?: (statement: ObservedStatement) => void;
}

/** 읽기 스냅숏을 여는 `BEGIN`의 옵션이다. 한 응답의 권한과 사실이 같은 시점이어야 하고, 읽기 경로는 쓰지 못해야 한다. */
const READ_SNAPSHOT_MODE = "isolation level repeatable read read only";

export class ManagedDatabase implements OnApplicationShutdown {
  readonly client: ReturnType<typeof postgres>;
  readonly database: ReturnType<typeof drizzle>;
  readonly #snapshots: ReturnType<typeof drizzle>;

  constructor(databaseUrl: string, options: ManagedDatabaseOptions = {}) {
    this.client = postgres(databaseUrl, {
      max: 10,
      connection: {
        application_name: "eatbid-api",
        statement_timeout: toMilliseconds(apiStatementTimeout),
        // API가 보내는 문장은 줄을 조금 읽고 짧게 끝나는데, 예상 비용이 PostgreSQL 기본 문턱을 넘으면 실행 전에 JIT 컴파일부터 한다. 사업장별 학습 값
        // 읽기는 줄을 읽는 데 1ms도 쓰지 않으면서 컴파일에 약 2.2초를 썼다(합성 운영 규모 DB, 2026-12-24, #1362). 이 연결에서만 끈다 — 많은 줄을 도는
        // dataplane 집계는 자기 연결에서 DB 기본값을 그대로 쓴다.
        jit: "off",
      },
    });
    const onStatement = options.onStatement;
    const logging = onStatement === undefined
      ? {}
      : { logger: { logQuery: (text: string, parameters: unknown[]) => onStatement({ text, parameters }) } };
    this.database = drizzle({ client: this.client, ...logging });
    this.#snapshots = drizzle({ client: beginningWith(this.client, READ_SNAPSHOT_MODE), ...logging });
  }

  /**
   * `repeatable read`, `read only` 트랜잭션에서 `work`를 돌린다. 격리 수준을 `BEGIN`에 함께 보낸다 — drizzle의 `transaction(work, config)`은 `BEGIN` 뒤에
   * `SET TRANSACTION`을 따로 보내, 스냅숏을 열 때마다 DB를 한 번 더 오간다(#1586).
   */
  readSnapshot<A>(work: (transaction: unknown) => Promise<A>): Promise<A> {
    return this.#snapshots.transaction(work);
  }

  async onApplicationShutdown(): Promise<void> {
    // Nest 자원 종료 단계가 풀의 유일한 소유자여야 drain 전에 연결이 먼저 끊기지 않는다.
    await this.client.end({ timeout: toMilliseconds(databaseCloseLimit) / 1_000 });
  }
}

/** drizzle은 `client.begin(work)`만 부르고 여는 문장의 옵션을 받지 않아, 그 호출에만 옵션을 끼운 같은 연결 풀을 준다. */
function beginningWith(client: ReturnType<typeof postgres>, options: string): ReturnType<typeof postgres> {
  const begin = <A>(work: (transaction: postgres.TransactionSql) => A | Promise<A>) => client.begin(options, work);
  return new Proxy(client, { get: (target, key) => key === "begin" ? begin : Reflect.get(target, key) as unknown });
}

/** 기능 모듈에 내보내는 query builder다. 연결을 닫는 driver client는 종료 단계의 소유자(`ManagedDatabase`)만 갖는다. */
export type Database = Omit<ManagedDatabase["database"], "$client">;

export function createManagedDatabase(databaseUrl: string, options: ManagedDatabaseOptions = {}): ManagedDatabase {
  return new ManagedDatabase(databaseUrl, options);
}
