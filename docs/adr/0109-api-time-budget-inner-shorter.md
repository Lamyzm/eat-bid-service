# 0109 — API 시간 예산은 안쪽이 더 짧다: DB < API 요청 < 웹

- Status: Proposed
- Date: 2026-12-10
- Supersedes: [ADR 0084](0084-small-transactions-and-database-owned-locks.md)가 "운영 바닥"으로 적은 API `statement_timeout` 16초(#337)의
  **값과 순서만** 대체한다(Accepted 되면). 0084의 나머지(작은 거래, DB가 쥐는 자물쇠, 백업 이전)는 그대로다.
- 관련 작업: [#571](https://github.com/Lamyzm/eat-bid-service/issues/571)(새 프로젝트 가이드 대조 B), 근거 장부
  [`docs/governance/guide-audit/backend.md`](../governance/guide-audit/backend.md) 1-12·B16-3·B10a-5
- 승인: 아직 없음. 운영 시간 제한을 바꾸는 일이라 사용자 결정이 필요하다.

## Context

2026-12-08 장부 조회가 DB에서 32초 넘게 돌며 새로고침마다 쌓였고, 풀 10개가 차서 서버 전체가 멈췄다(#337). 그때
`apps/server/src/platform/database/managed-database.ts`에 API 연결 `statement_timeout` 16초를 걸었다. 값은 "웹이 가장 무거운
조회도 15초에 포기하니 그보다 조금 길게"였다. 더 짧으면 매시 `pg_dump` 직후 평소 3초 화면이 느려질 때 오류로 바뀐다는 이유였다.

새 프로젝트 가이드(코드패턴-백엔드 B16, 원칙 §4 보강)는 반대 순서를 규칙으로 둔다. **DB 8초 < API 요청 10초 < 브라우저 12초.**
바깥이 먼저 끊으면 안쪽은 아무도 기다리지 않는 일을 끝까지 하고, 사용자는 code 없는 시간 초과만 본다. 안쪽이 먼저 끊어야 서버가
`DEPENDENCY_UNAVAILABLE` 503과 request id를 담아 답하고, 그 연결이 풀로 돌아온다.

지금 우리 상태(2026-12-10 코드):

1. DB 16초가 웹 예산보다 길다. 웹 예산은 `apps/web/src/api/_transport/request-resilience.ts`가 소유한다: 서버 렌더 조회 3초(재시도
   1~2번), 무거운 개인 조회 15초(재시도 없음), 브라우저 조회 8초(재시도 2번). 브라우저 조회는 8초에 포기하고 **같은 요청을 두 번 더**
   보내므로, 느린 질의 하나가 DB에서 16초씩 최대 세 벌 쌓인다. 무거운 조회도 웹이 15초에 포기한 뒤 1초 동안 아무도 안 기다리는
   질의를 쥔다.
2. API 요청 전체의 시간 상한이 없다. 질의 하나는 16초에 끊기지만, 질의를 여러 번 하는 요청은 16초 × 질의 수까지 간다.
3. **풀 대기 상한이 없다.** 드라이버 postgres.js는 연결 10개가 다 차면 다음 질의를 줄 세워 끝없이 기다린다. node-postgres의
   `connectionTimeoutMillis` 같은 옵션이 없다(`postgres@3.4.9` `connect_timeout`은 새 연결을 맺는 상한일 뿐이다). 32초 사고 때
   "서버 전체 멈춤"이 바로 이 대기다.
4. 16초를 고른 이유였던 매시 `pg_dump`는 ADR 0084·0085로 WAL 연속 백업으로 옮겼다. 백업 직후 느려짐이라는 전제가 지금도 맞는지 다시 재야 한다.
5. 풀 크기는 `max: 10` 하드코딩이고 식이 문서에 없다.

## Decision(제안)

1. **순서를 규칙으로 둔다.** `DB statement_timeout < API 요청 예산 < 웹 fetch 예산`. 각 값은 한 파일이 의미 타입 상수로 소유하고, 세
   값의 순서를 시험 하나가 단언한다(서버 상수와 웹 상수를 함께 읽는 시험).
2. **값(제안, 측정 뒤 확정).** 웹 예산이 조립 지점마다 다르므로(3·8·15초) 서버 쪽도 한 값이 아니라 operation 묶음마다 둔다.
   무거운 조회는 DB 12초 < API 요청 14초 < 웹 15초, 나머지는 DB 6초 < API 요청 7초 < 브라우저 8초를 제안한다(무거운 묶음은
   `set local statement_timeout`으로 그 거래 안에서만 늘린다). 가이드의 8·10·12초는 우리 최장 조회(장부·분석)
   실측이 없어 그대로 들이지 않는다. 확정 전에 `pg_stat_statements` 상위 질의의 p99(#346)를 잰다.
   추천안 채택(사장님 2026-12-11): 순서는 규칙으로 두되 값은 `pg_stat_statements` 상위 질의 p99(#346)를 잰 뒤에만 바꾼다. 상태는 Proposed 유지.
3. **API 요청 예산은 풀 대기를 포함한다.** 요청이 들어온 시각부터 재고, 넘기면 503 `DEPENDENCY_UNAVAILABLE`로 답한다. postgres.js에
   대기 상한이 없으므로, 요청 예산이 풀 대기의 상한 역할을 한다. 질의 자체는 `statement_timeout`이 끊는다(Node 쪽 시간 제한은
   서버 질의를 취소하지 못한다).
4. **풀 크기 식을 적는다.** `server 파드 수 × max(10) + dataplane 동시 일꾼 × 1 + migrator 1 + 관리 접속 여유 ≤ max_connections`.
   식과 현재 값을 runtime-and-deployment 문서에 둔다.
5. 연결 시작 매개변수로 시간 제한을 거는 지금 방식은 CNPG 직결이라 유지한다. 트랜잭션 모드 풀러(PgBouncer)를 들이면 역할
   설정(`ALTER ROLE … SET`)으로 옮긴다 — 풀러는 시작 매개변수를 무시하거나 거부한다.

## Consequences

- 느린 조회가 웹이 포기하기 전에 503으로 끝나 로그에 원인 class와 request id가 남는다. 지금은 웹 쪽 시간 초과만 남는다.
- 12초를 넘던 정상 조회가 있다면 503으로 바뀐다. 그래서 2번 값은 측정 뒤에만 바꾼다.
- 요청 예산 구현은 Express 앞단에 시간 제한을 두는 일이라 종료 drain(`shutdown-coordinator.ts`)·완료 로그와 겹친다. 같은 PR에서
  `operational-http.e2e.test.ts`에 시험을 더한다.

## Rejected alternatives

- **드라이버를 node-postgres로 바꿔 `connectionTimeoutMillis`를 쓴다.** 풀 대기 상한 하나를 위해 driver 타입 경계
  (AGENTS 17의 `postgresInstant`·`AuctionRow`)와 drizzle adapter 전체를 바꾸는 일이다. 요청 예산이 같은 효과를 낸다.
- **가이드 값(8·10·12초)을 그대로 들인다.** 우리 웹 예산은 15초이고 최장 조회 실측이 없다. 숫자보다 순서가 규칙이다.
- **16초를 유지한다.** 순서가 뒤집힌 채라 #337의 "쌓임"이 1초 폭으로 남고, 풀 대기 무한은 그대로다.
