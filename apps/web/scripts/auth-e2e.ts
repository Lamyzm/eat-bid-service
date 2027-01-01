/**
 * @module 책임: 인증 E2E와 새 업체 한 바퀴 E2E(#530)가 실제 migration DB·실제 Nest 조립·실제 서명 세션 위에서 돌도록 수명주기를
 * 열고 닫고, Playwright child(web, 그 뒤 확장)에 세션 쿠키를 메모리로만 넘긴다.
 *
 * Bun으로 직접 실행하는 이유는 둘이다. 저장소의 disposable database fixture가 `bun:test`의 `expect`와
 * `Bun.spawn`을 쓰므로 Node Playwright worker에서 그대로 import할 수 없고, `bun test`로 실행하면 web의
 * happy-dom preload가 서버 조립이 쓰는 전역까지 바꿔 버린다. Playwright는 기존 Node CLI를 child로 띄운다.
 */
// 실행 cwd는 `apps/server`다. Bun은 진입점의 project tsconfig 하나로 전부 transpile하는데, web tsconfig에는
// `emitDecoratorMetadata`가 없어 Nest DI가 생성자 타입을 잃고 bootstrap이 `abortOnError`로 조용히 죽는다.
// Playwright child의 cwd는 이 파일 위치에서 따로 계산하므로 실행 cwd에 매이지 않는다. 같은 이유로 이
// 파일은 web tsconfig의 exclude에 있다. web 설정으로 server 소스를 다시 검사하면 이 harness와 무관한
// 오류가 web typecheck의 결과가 된다.
import { expect } from 'bun:test';
import { fixedClock, systemClock } from '@eatbid/domain';
import { meV1Operations } from '@eatbid/contracts';
import { createApp } from '../../server/src/bootstrap/create-app';
import { parseEnvironment } from '../../server/src/platform/config/environment';
import { withAccountDatabase } from '../../server/fixtures/account.fixture';
import {
  createTestAuth,
  signInThroughAdapter,
  testAuthSecret
} from '../../server/fixtures/auth-session.fixture';
import {
  JOURNEY_AREA_CODE_VALUE_ID,
  JOURNEY_AUCTIONS,
  JOURNEY_FIRMS,
  JOURNEY_LEARNED,
  JOURNEY_SEAT_ITEM,
  newFirmJourneySeed
} from '../../server/fixtures/new-firm-journey.fixture';
import { EXTENSION_ORIGIN } from '../../extension/scripts/extension-identity.mjs';

// 기본 포트는 CI(Linux)의 값이다. Windows는 예약 대역이 재부팅마다 바뀌어 로컬에서는 환경 값으로 바꾼다.
const WEB_PORT = process.env.EATBID_AUTH_E2E_WEB_PORT ?? '3147';
const API_PORT = Number(process.env.EATBID_AUTH_E2E_API_PORT ?? '4447');
const WEB_ORIGIN = `http://127.0.0.1:${WEB_PORT}`;
const API_ORIGIN = `http://127.0.0.1:${API_PORT}`;
const webDirectory = new URL('..', import.meta.url);
const extensionDirectory = new URL('../../extension/', import.meta.url);
/** web child가 화면에서 읽은 값을 남기고 확장 child가 같은 값인지 대조하는 파일이다. 값과 공고번호만 담고 쿠키는 담지 않는다. */
const journeyValuesFile = Bun.fileURLToPath(new URL('test-results/auth/journey-values.json', webDirectory));

/**
 * 합성 사업자등록번호다. 검증번호는 통과하지만 실제 납품업체의 번호가 아니다. 하나는 원본 관측이 있는
 * 상태를, 다른 하나는 아직 관측되지 않은 상태를 만들어 두 표현이 실제로 갈라지는지 본다.
 */
const OBSERVED_SYNTHETIC_NUMBER = '9000000016';
const UNOBSERVED_SYNTHETIC_NUMBER = '9000000020';
const SYNTHETIC_CODE_VALUE_ID = 9007199254741001n;
const SYNTHETIC_SUPPLIER_PARTY_ID = 9007199254741003n;

// EAT-114 명단 seed에는 번호→SupplierParty 관계가 없다. 그 관계가 없으면 "관측됨"과 "미관측"의 차이를
// 화면에서 대조할 수 없어 대조 실패와 미관측을 구분하지 못한다.
const syntheticSupplierSql = `
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${SYNTHETIC_CODE_VALUE_ID}, 9007199254740993, '${OBSERVED_SYNTHETIC_NUMBER}');
  insert into core.supplier_party (supplier_party_id, type, business_number_code_value_id)
  overriding system value
  values (${SYNTHETIC_SUPPLIER_PARTY_ID}, 'company', ${SYNTHETIC_CODE_VALUE_ID});
`;

function cookieValue(headers: Headers): string {
  const cookie = headers.get('cookie');
  if (!cookie) throw new Error('서명된 세션 쿠키가 필요합니다.');
  return cookie;
}

async function runChild(
  command: readonly string[],
  cwd: URL,
  environment: Record<string, string>
): Promise<number> {
  const child = Bun.spawn([...command], {
    cwd: Bun.fileURLToPath(cwd),
    stdio: ['inherit', 'inherit', 'inherit'],
    // 쿠키는 child 전용 환경으로만 건넨다. 명령 인자, 파일, 공개 helper endpoint에 남기지 않는다.
    env: { ...process.env, ...environment }
  });
  return await child.exited;
}

/**
 * 운영자 계정을 만든다. principal은 화면의 `시작하기`와 같은 초기화 command가 만들고, 운영 권한은 운영에서도 사람이 DB에 직접
 * 주는 행이라(권한 부여 화면이 없다) 같은 방식으로 owner 연결에서 넣는다.
 */
async function grantOperator(
  owner: { unsafe: (query: string) => Promise<unknown> },
  cookie: string
): Promise<void> {
  const response = await fetch(
    `${API_ORIGIN}${meV1Operations.initializeCurrentAccount.buildPath({ path: undefined })}`,
    { method: 'POST', headers: { cookie, origin: WEB_ORIGIN } }
  );
  if (!response.ok) throw new Error(`운영자 계정 초기화 실패: ${response.status}`);
  const { principalId } = (await response.json()) as { principalId: string };
  await owner.unsafe(`
    insert into app.operator_grant (principal_id, granted_by_principal_id, reason)
    values (${BigInt(principalId)}, ${BigInt(principalId)}, '새 업체 한 바퀴 e2e 운영자');
  `);
}

// 실패를 조용히 종료 코드로만 남기지 않는다. 이 harness는 container·서버·browser 세 수명주기를 걸치므로
// 어느 단계에서 멈췄는지가 곧 진단이다.
function step(message: string): void {
  console.log(`[auth-e2e] ${message}`);
}

try {
  await withAccountDatabase(async ({ api, apiUrl, owner }) => {
    step('일회용 PostgreSQL 준비 완료');
    // 기준 시각을 한 번 정해 seed와 Nest가 같이 쓴다. 달이 바뀌는 순간에 돌아도 맞춤 창과 내일 마감이 서로 어긋나지 않는다.
    const now = systemClock.now();
    await owner.unsafe(syntheticSupplierSql);
    await owner.unsafe(newFirmJourneySeed(now));
    const { auth } = createTestAuth(api);
    const signIn = async (email: string, name: string) =>
      cookieValue((await signInThroughAdapter(auth, { email, name })).headers);
    const cookies = {
      EATBID_E2E_SESSION_COOKIE_FIRST: await signIn('e2e-first@example.com', '첫째 사용자'),
      EATBID_E2E_SESSION_COOKIE_SECOND: await signIn('e2e-second@example.com', '둘째 사용자'),
      EATBID_E2E_SESSION_COOKIE_OPERATOR: await signIn('e2e-operator@example.com', '운영자'),
      EATBID_E2E_SESSION_COOKIE_MANY: await signIn('e2e-many@example.com', '기록 많은 사장님'),
      EATBID_E2E_SESSION_COOKIE_FEW: await signIn('e2e-few@example.com', '기록 적은 사장님'),
      EATBID_E2E_SESSION_COOKIE_NONE: await signIn('e2e-none@example.com', '기록 없는 사장님')
    };
    step('실제 provider adapter로 여섯 계정의 서명 세션 생성');

    const runtime = await createApp({
      environment: parseEnvironment({
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        // 확장은 Next를 거치지 않고 Nest에 바로 묻는다. 확장 origin은 운영과 같은 고정 id로 허용 목록에 든다(ADR 0032 §9).
        CORS_ORIGINS: `${WEB_ORIGIN},${EXTENSION_ORIGIN}`,
        DATABASE_URL: apiUrl,
        BETTER_AUTH_SECRET: testAuthSecret,
        BETTER_AUTH_URL: WEB_ORIGIN,
        GOOGLE_CLIENT_ID: 'test-client-id',
        GOOGLE_CLIENT_SECRET: 'test-client-secret'
      }),
      clock: fixedClock(now),
      logWriter: () => undefined,
      databaseReadiness: { isReady: () => Promise.resolve(true) }
    });
    await runtime.listen(API_PORT, '127.0.0.1');
    step(`Nest 조립을 ${API_ORIGIN}에 연결`);

    const journey = {
      EATBID_E2E_API_ORIGIN: API_ORIGIN,
      EATBID_E2E_JOURNEY_VALUES_FILE: journeyValuesFile,
      EATBID_E2E_JOURNEY: JSON.stringify({
        firms: {
          many: JOURNEY_FIRMS.many.businessNumber,
          few: JOURNEY_FIRMS.few.businessNumber,
          none: JOURNEY_FIRMS.none.businessNumber
        },
        areaCodeValueId: JOURNEY_AREA_CODE_VALUE_ID.toString(),
        seatItem: JOURNEY_SEAT_ITEM,
        auctions: JOURNEY_AUCTIONS,
        percents: JOURNEY_LEARNED.percents
      })
    };
    let exitCode: number;
    try {
      await grantOperator(owner, cookies.EATBID_E2E_SESSION_COOKIE_OPERATOR);
      step('운영자 권한 부여');
      exitCode = await runChild(
        ['pnpm', 'exec', 'playwright', 'test', '--config', 'playwright.auth.config.ts'],
        webDirectory,
        {
          ...cookies,
          ...journey,
          EATBID_AUTH_E2E_WEB_PORT: WEB_PORT,
          EATBID_E2E_OBSERVED_BUSINESS_NUMBER: OBSERVED_SYNTHETIC_NUMBER,
          EATBID_E2E_UNOBSERVED_BUSINESS_NUMBER: UNOBSERVED_SYNTHETIC_NUMBER
        }
      );
      step(`web 검증 종료 코드 ${exitCode}`);
      if (exitCode === 0) {
        // 확장은 가짜 Server 대신 이 Nest에 붙여 다시 빌드한다. 사이트 origin이 곧 API origin이다.
        const extensionEnvironment = { EATBID_FAKE_SERVER_PORT: String(API_PORT) };
        exitCode = await runChild(['node', 'scripts/build-for-e2e.mjs'], extensionDirectory, extensionEnvironment);
        if (exitCode === 0) {
          exitCode = await runChild(
            ['pnpm', 'exec', 'playwright', 'test', '--config', 'playwright.journey.config.ts'],
            extensionDirectory,
            { ...extensionEnvironment, ...cookies, ...journey }
          );
        }
        step(`확장 검증 종료 코드 ${exitCode}`);
      }
    } finally {
      // child가 끝난 뒤에만 서버를 닫는다. 먼저 닫으면 실패 원인이 "연결 거부"로 덮인다.
      await runtime.shutdown();
      step('Nest 조립 종료');
    }
    expect(exitCode).toBe(0);
  });
  step('완료');
} catch (error) {
  console.error('[auth-e2e] 실패', error);
  process.exitCode = 1;
}
