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
 * 트랜잭션을 연 채 아무 질의도 보내지 않는 연결을 DB가 끊는 시간이다(#571).
 *
 * 읽기 경로가 트랜잭션을 닫지 않고 연결을 풀에 돌려주면 다음 요청의 쓰기가 그 안에 savepoint로 들어가 성공한 채 행만
 * 사라진다(2026-09-17 정시 수집 22시간 중단). 서버의 트랜잭션은 질의 사이에 네트워크를 기다리지 않으므로, 질의 시간 제한과
 * 같은 길이를 넘겨 쉬는 트랜잭션은 놓친 것으로 보고 PostgreSQL이 연결째 끝내게 한다.
 * 이것은 보조 장치다: 풀이 바쁘면 다른 요청이 16초 안에 그 연결을 다시 집어 쉬는 시간이 매번 처음부터 다시 센다. 1차 방어는
 * 트랜잭션을 drizzle `transaction()` 콜백으로만 열게 하는 `manual-transaction` 검사다.
 */
export const apiIdleInTransactionTimeout = seconds(16);

/**
 * 잠금 하나를 기다리는 최대 시간이다(#571).
 *
 * 마이그레이션·백업이 테이블 잠금을 쥐면 그 뒤의 읽기는 질의 시간 제한 16초를 꽉 채워 기다리고 풀이 바닥난다. 질의 제한보다
 * 짧게 두어 잠금 대기를 55P03으로 먼저 끝낸다. 55P03은 결함이 아니라 그 순간 DB 사정이라 adapter가 감싼 경로든 전역 필터든
 * 503으로 나가고(`isTransientDatabaseFailure`), 웹은 GET만 정해진 횟수로 다시 시도한다. 그래서 마이그레이션 중에는 16초 느린
 * 응답 대신 짧은 503이 몇 번 보일 수 있다 — 풀 전체가 멈추는 것보다 낫다고 보고 고른 맞바꿈이다.
 */
export const apiLockTimeout = seconds(5);

export class ManagedDatabase implements OnApplicationShutdown {
  readonly client: ReturnType<typeof postgres>;
  readonly database: ReturnType<typeof drizzle>;

  constructor(databaseUrl: string) {
    this.client = postgres(databaseUrl, {
      max: 10,
      connection: {
        application_name: "eatbid-api",
        statement_timeout: toMilliseconds(apiStatementTimeout),
        idle_in_transaction_session_timeout: toMilliseconds(apiIdleInTransactionTimeout),
        lock_timeout: toMilliseconds(apiLockTimeout),
      },
    });
    this.database = drizzle({ client: this.client });
  }

  async onApplicationShutdown(): Promise<void> {
    // Nest 자원 종료 단계가 풀의 유일한 소유자여야 drain 전에 연결이 먼저 끊기지 않는다.
    await this.client.end();
  }
}

export function createManagedDatabase(databaseUrl: string): ManagedDatabase {
  return new ManagedDatabase(databaseUrl);
}
