/**
 * @module 책임: 체험 계정의 읽기 전용 세션을 만들어 쿠키를 표준 출력으로 내는 명령을 소유한다(ADR 0159 결정 6).
 *
 * server 파드 안에서만 쓴다. 파드 안의 환경 변수로 연결하고 서명하므로, 파드에서 명령을 실행할 수 있는 사람만 부를 수 있다. 계정을 고르는 입력은 받지 않는다.
 */
import { systemClock } from "@eatbid/domain";
import { readEnvironment, type Environment } from "../config/environment";
import { createAuthDatabaseBinding } from "../database/auth-database-adapter";
import { createManagedDatabase } from "../database/managed-database";
import { findSealedAccountSubject, type SubjectDatabase } from "../database/sealed-account-subject";
import { LoggingModule } from "../logging/logging.module";
import { createAuthInstance, type AuthInstance } from "./auth-instance";

/** 응답의 `Set-Cookie` 줄들이다. 체험 계정이 없거나 정한 꼴이 아니면 null이다. 앞서 낸 세션은 끝난다. */
export async function issueTrialSession(
  { auth, database }: { readonly auth: AuthInstance; readonly database: SubjectDatabase },
): Promise<readonly string[] | null> {
  const userId = await findSealedAccountSubject(database, "trial");
  if (userId === null) return null;
  const { headers, response } = await auth.api.issueReadOnlySession({ body: { userId }, returnHeaders: true });
  return response === null ? null : headers.getSetCookie();
}

async function runTrialSession(environment: Environment): Promise<readonly string[]> {
  if (environment.auth === null) throw new Error("Authentication is not configured");
  const connection = createManagedDatabase(environment.databaseUrl);
  try {
    const auth = createAuthInstance({
      environment: environment.auth,
      database: createAuthDatabaseBinding(connection),
      trustedOrigins: environment.corsOrigins,
      // 부르는 쪽은 표준 출력을 쿠키로 읽는다. 로그는 표준 오류로 보낸다.
      logger: LoggingModule.create(environment, systemClock, (line) => console.error(line)),
    });
    const cookies = await issueTrialSession({ auth, database: connection.database });
    if (cookies === null) throw new Error("Trial account is missing or not sealed");
    return cookies;
  } finally {
    await connection.client.end();
  }
}

if (require.main === module) {
  void Promise.resolve().then(() => runTrialSession(readEnvironment())).then((cookies) => console.log(cookies.join("\n")), (error: unknown) => {
    // 예외 객체 전체를 쓰지 않는다. driver 예외의 cause와 stack에는 연결 URL이 들어 있을 수 있다.
    console.error(`체험 세션을 만들지 못했습니다: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
    process.exitCode = 1;
  });
}
