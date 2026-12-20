/**
 * @module 책임: 첫 접속 속도 예산(#1166)을 재는 수명주기 — 합성 운영 규모 일회용 DB(1/100 자료 + 운영 통계, ADR 0125 결정 5와 같은
 * 채우기), 사업장 10곳 계정, 갓 띄운 Nest, 프로덕션 build web — 를 열고 닫고, Playwright child에 세션 쿠키와 화면 주소를 메모리로만 넘긴다.
 *
 * warm 측정 금지가 이 harness의 까닭이다. #1162는 같은 화면을 여러 번 연 뒤의 0.35초를 보고했지만 운영 첫 접속은 8.8초였다. 그래서
 * 서버 둘(Nest·Next)과 DB를 모두 갓 띄운 상태에서 화면마다 한 번씩만 캐시 빈 브라우저로 연다.
 *
 * 실행 cwd는 `apps/server`다(auth-e2e.ts와 같은 까닭 — Nest DI가 생성자 타입을 잃지 않게 서버 tsconfig로 transpile한다).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fixedClock, Temporal } from '@eatbid/domain';
import { createApp } from '../../server/src/bootstrap/create-app';
import { parseEnvironment } from '../../server/src/platform/config/environment';
import { disposableDatabase } from '../../server/fixtures/disposable-database.fixture';
import { testAuthSecret } from '../../server/fixtures/auth-session.fixture';
import { advanceAppIdentities, seedSyntheticVolume } from '../../server/fixtures/load/synthetic-seed';
import { readPlanSamples } from '../../server/fixtures/read-plan/plan-samples';

// 기본 포트는 CI(Linux)의 값이다. Windows는 예약 대역이 재부팅마다 바뀌어 로컬에서는 환경 값으로 바꾼다.
const WEB_PORT = process.env.EATBID_FIRST_VISIT_WEB_PORT ?? '3148';
const API_PORT = Number(process.env.EATBID_FIRST_VISIT_API_PORT ?? '4448');
const WEB_ORIGIN = `http://127.0.0.1:${WEB_PORT}`;
const API_ORIGIN = `http://127.0.0.1:${API_PORT}`;
const webDirectory = new URL('..', import.meta.url);
const serverDirectory = new URL('../../server/', import.meta.url);
const planFile = Bun.fileURLToPath(new URL('test-results/first-visit/plan.json', webDirectory));

function step(message: string): void {
  console.log(`[first-visit] ${message}`);
}

async function run(command: readonly string[], cwd: URL, environment: Record<string, string>): Promise<number> {
  const child = Bun.spawn([...command], {
    cwd: Bun.fileURLToPath(cwd),
    stdio: ['inherit', 'inherit', 'inherit'],
    env: { ...process.env, ...environment }
  });
  return await child.exited;
}

try {
  await disposableDatabase({
    task: 'first-visit',
    migrationApplyCount: 1,
    seed: (owner) => seedSyntheticVolume(owner as never)
  }).withDatabase(async ({ owner, ownerUrl, apiUrl }) => {
    await advanceAppIdentities(owner as never);
    step('합성 운영 규모 DB 준비 완료');
    mkdirSync(path.dirname(planFile), { recursive: true });
    // 계정 하나 = 사업장 10곳(load-plan의 첫 계정). 계정·작업공간은 서버의 첫 진입과 같은 저장소로 만든다.
    const planned = await run(['bun', 'fixtures/load/load-plan.ts', ownerUrl, planFile], serverDirectory, {
      LOAD_ACCOUNTS: '1',
      LOAD_FIX_CHECK_DIGITS: 'synthetic',
      BETTER_AUTH_SECRET: testAuthSecret
    });
    if (planned !== 0) throw new Error(`계정 계획 실패: ${planned}`);
    const plan = JSON.parse(readFileSync(planFile, 'utf8')) as {
      readonly now: string;
      readonly accounts: readonly { readonly cookie: string }[];
    };
    const cookie = plan.accounts[0]?.cookie;
    if (cookie === undefined) throw new Error('계정 쿠키가 없습니다.');
    const samples = await readPlanSamples(owner as never);
    step('사업장 10곳 계정과 세션 생성');

    const runtime = await createApp({
      environment: parseEnvironment({
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        CORS_ORIGINS: WEB_ORIGIN,
        DATABASE_URL: apiUrl,
        BETTER_AUTH_SECRET: testAuthSecret,
        BETTER_AUTH_URL: WEB_ORIGIN,
        GOOGLE_CLIENT_ID: 'test-client-id',
        GOOGLE_CLIENT_SECRET: 'test-client-secret'
      }),
      // 합성 자료의 "지금"은 표본 공고의 개찰 시각이다. 그 시각에 멈추면 표본 공고는 결과 공개 전(개찰 뒤 21~24분)이라 상세가
      // 결과를 기다리며 뼈대를 계속 다시 읽는다. 결과가 선 두 시간 뒤로 둔다 — 넣을 공고·결과는 여전히 같은 날이다.
      clock: fixedClock(Temporal.Instant.from(plan.now).add({ hours: 2 })),
      logWriter: () => undefined,
      databaseReadiness: { isReady: () => Promise.resolve(true) }
    });
    await runtime.listen(API_PORT, '127.0.0.1');
    step(`갓 띄운 Nest를 ${API_ORIGIN}에 연결`);
    let exitCode: number;
    try {
      exitCode = await run(
        ['pnpm', 'exec', 'playwright', 'test', '--config', 'playwright.first-visit.config.ts'],
        webDirectory,
        {
          EATBID_FIRST_VISIT_API_ORIGIN: API_ORIGIN,
          EATBID_FIRST_VISIT_WEB_PORT: WEB_PORT,
          EATBID_FIRST_VISIT_COOKIE: cookie,
          EATBID_FIRST_VISIT_AUCTION_ID: samples.auctionAttemptId.toString(),
          EATBID_FIRST_VISIT_ORGANIZATION_ID: samples.organizationId.toString(),
          EATBID_FIRST_VISIT_FIRM_ID: samples.supplierPartyId.toString()
        }
      );
      step(`첫 접속 측정 종료 코드 ${exitCode}`);
    } finally {
      await runtime.shutdown();
      step('Nest 종료');
    }
    if (exitCode !== 0) process.exitCode = exitCode;
  });
} catch (error) {
  console.error('[first-visit] 실패', error);
  process.exitCode = 1;
}
