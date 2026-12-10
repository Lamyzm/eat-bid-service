# 0101 — 값·지표의 근거는 계약의 근거 값으로 응답 머리에 싣고, 서버는 구조값만 내고 글은 화면이 만든다

- Status: Proposed
- Date: 2026-12-10
- Supersedes: [ADR 0076](0076-learned-pick-as-recommended-amount-engine.md) 결정 8 일부 — 넣는 화면(넣을 공고·확장 값 칸)에 학습 값의 계산 시각 한 줄을 둔다(결정 8, 추천안 채택(사장님 2026-12-11)). 0076 결정 8의 나머지(근거 글은 넣는 화면에 두지 않음)는 그대로다
- 함께 보는 결정: [ADR 0027](0027-predicted-win-probability-in-scope.md) 조건 2·3, [ADR 0062](0062-recommended-bid-in-scope.md) 결정 2,
  [ADR 0068](0068-bid-display-ledger.md)(장부), [ADR 0076](0076-learned-pick-as-recommended-amount-engine.md) 결정 8(값 근거는 응답 머리에),
  [ADR 0089](0089-account-pass-gates-values.md) 결정 7(opt-in과 배포 순서), [ADR 0090](0090-value-models-behind-one-port.md) 결정 2·4(장부 고정, 모델 버전),
  [PDR-0022](../product/decisions/0022-evidence-in-four-places.md)(화면 자리)
- 관련 작업: #564. 기획·명세는 [`evidence-display.md`](../product/evidence-display.md)

## Context

루트 AGENTS 7은 모든 지표에 표본 수·기간·실행·계산 버전·산출 시각을 남기라고 하고, ADR 0062 결정 2는 값을 규칙 버전·검증 기간과 표본·보정 상태와
함께 내라고 한다. ADR 0076 결정 8은 학습 값의 근거(모형 판, 학습 달 범위, 검증, 값 build 계산 시각, 확인 달 성적표)를 넣을 공고 응답 머리에 싣는다.

2026-12-10 전수 조사와 반증 리뷰(evidence-display §2)에서 드러난 일:

- 응답마다 근거 필드 이름과 모양이 다르다. 웹은 화면마다 다른 필드를 골라 다른 글 함수로 그린다.
- 넣을 공고와 장부의 `asOf`는 요청 시각(`clock.now()`)이다. 숫자의 나이가 아니다. 학습 값을 장부로 마감까지 고정하자는 안(ADR 0090 결정 2, Proposed)대로라면 화면의
  값이 며칠 전 build일 수 있는데, 응답은 그것을 말하지 않는다.
- 확장 값 응답(`businessBidValueV1Response`)과 값 칸(`businessValueSchema`)에는 시각이 없다.
- 버전이 세 꼴이다: 장부 `calculationVersion`(문자열), 학습 모형(sha256 앞 12자리), floor 규칙(`KstDate`).
- `include` query가 일곱 endpoint에서 단일 값이고, 그중 근거를 실을 넷이 이 결정의 대상이다(`business-bid-value`, `auction-ledger`, `get-auction-bid-position`, `floor-lines`). state-words는
  `include=reason`을 더할 참이다.

## Decision

1. **근거 값 schema를 `packages/contracts`에 둔다.** 이름은 `displayEvidence`다 — `evidence`는 이미 여러 응답(전국 공식 판정 `clear|weak` 등)이
   다른 뜻으로 쓴다. 전국 공식의 `evidence: clear|weak`("배수 95% 하한이 1 이하인가")와 `selection`은 그대로 두고 `sufficiency`에 옮기지 않는다. 기준 시각(`asOf`: 시각과 그 원천 종류, 모르면 null), 신선도(이미 있는 `analysisFreshnessSchema`
   재사용, 분석 응답만), 기간(`grain` discriminatedUnion: 달이면 `KstMonth`의 `from`·`to`, 날이면 이미 있는 `analysisPeriodSchema`를 `safeExtend`), 센 것(단위·건수·차트 단위의 뺀 사유별 건수, 준비 불가면 null — `analysisPeriodExclusionsSchema`는 발행 원장이 한 달에 뺀 전국 공고 수라 뜻이 달라 재사용하지 않는다),
   판정(`sufficiency`: `enough`·`withheld`(사유 코드: 표본·제외 부담·measurement drift·population drift·다봉)·`not-assessed`), 계산 참조(이미 있는 버전 schema들의 판별 union), eaT에서 읽은 시각이다. 묶음은 `kind`(`value`·`analysis`)로 판별해 판정과 신선도는 분석 묶음에만 둔다. 정정 판정은 넣지 않는다 — 값을 마감까지 고정하는 ADR 0090이 정할 때 함께 정한다. atom → value 순서로
   조립하고(AGENTS 16), 의미 타입을 쓴다(AGENTS 15). 버전들을 문자열 하나로 뭉치지 않는다.
   **`AnalysisEvidenceContract/v1`(decision-support §2.3, 아직 구현 전)과의 관계:** 그 계약은 분석 결과 전체의 읽기 계약이고, 근거 값은 그중
   화면에 보일 몇 칸만 뽑은 **표시 투영**이다. 그 계약을 대체하지 않는다. 그 계약이 생기면 분석 묶음은 거기서 파생하고, 값·장부 묶음은 그
   계약 밖이라 각자의 응답에서 채운다.
2. **기준 시각은 숫자의 나이고, 원천은 아래 표 하나가 정한다.** PDR-0022와 `evidence-display.md`는 이 표를 가리키기만 한다. 빌드로 만든 숫자에
   요청 시각을 근거 시각으로 내지 않는다. 요청 때마다 다시 계산하는 값은 나이를 말할 시각이 없어 `asOf`가 null이고 화면은 그리지 않는다.
   `asOf.source`는 `value-build`·`mart-build` 둘이다. 고객 화면에 그리는 값의 시각은 `… 계산`, 자료는 `… 기준`이다. 한 구역에 원천이 섞이면 가장 오래된 시각과 그 원천의 글을 쓴다.

   | 숫자 | `asOf.source`와 시각 | 화면 글 | 지금 있는 곳 | 새로 할 일 |
   |---|---|---|---|---|
   | 학습 값(K2) | `value-build`: 값 build 계산 시각 | `… 계산` | 넣을 공고 `learnedPick.valueBuild.computedAt` | 확장 값 응답에도 싣는다(공고 상세 응답은 학습 값을 싣지 않는다) |
   | 장부에 찍힌 학습 값 | `value-build`: 그 줄을 낸 값 build 계산 시각 | `… 계산` | 장부 `basis.learnedValueBuild.computedAt` | — (마감까지 고정하는 일은 ADR 0090이 정한다) |
   | 이번 달 맞춤(학습 값이 꺼진 곳 — 지금 대부분 고객) | 없음(`asOf` null) — 요청 때마다 지난 달들 창으로 다시 고른다 | 그리지 않는다 | — | 쓴 창을 `period`로 싣는다 |
   | 88% 규칙·전국 공식 | `mart-build`: 참여 수를 읽은 열린 공고 스냅샷 build 계산 시각 | 고객 화면에 그리지 않는다(운영자 화면만) | 열린 공고 응답의 `openAuctionSnapshotBuild`(넣을 공고 응답에는 없다) | 넣을 공고 읽기에 더해 근거 묶음에 싣는다. 넣을 공고 화면에는 그리지 않는다 |
   | 아침 갱신 | `mart-build`: 개찰 결과를 반영한 결과 요약 build 계산 시각 | `… 기준` | 없음 | 읽기에 build 시각을 더한다 |
   | mart 차트·표 | `mart-build`: build 계산 시각(`sourceCutoffAt`이 있으면 그것) | `… 기준` | `meta.build.computedAt` | — |
   | 장부 화면(결과·성적·학교) | `mart-build`: 장부가 읽은 회차 요약 build 계산 시각 | `… 기준` | `basis.roundSummaryBuildId`(시각은 조인) | build 시각을 싣는다. 새 집계를 만들지 않는다 |

   넣을 공고 응답의 `asOf`(요청 시각)는 마감 칩과 오늘 마감 제외의 기준이라 그대로 두고, 근거 시각은 근거 묶음에 따로 싣는다. 기간은 응답에
   실린 것만이 권위이고 웹은 창을 다시 세지 않는다. 응답 창 안의 부분 창(장부 12달 안의 성적 3달)도 서버가 근거 값으로 싣는다. 지금 쿼리
   계약(사업장 장부의 `fromMonth`·`throughMonth`)은 바꾸지 않는다.
3. **서버는 글을 싣지 않는다.** 버전 이름·시각 글·기간 글을 응답에 넣지 않는다(state-words 결정 2와 같은 경계). 시각·기간·건수 글 함수 하나를
   React·DOM을 모르는 순수 TypeScript로 두고 웹·확장이 함께 쓴다. 고객 화면은 계산 참조를 읽지 않는다(PDR-0022 결정 5). 운영자 화면은 원문을 그린다.
4. **근거는 응답 머리에 묶음으로 둔다.** 응답 머리에 근거 묶음 목록을 두고 값·차트 줄은 묶음 번호를 가리킨다. 같은 근거를 쓰는 값이 많은 넣을
   공고 응답이 커지지 않는다. 확장 값 응답은 묶음이 하나다. 성적은 근거 값에 넣지 않는다 — 지금 성적은 웹 `ledger-score.ts`가 장부 줄을 세어
   만들고(창 규칙 포함), 그 창 규칙을 서버로 옮기는 일은 구현 조각 3이 맡는다. 값 응답이 장부를 새로 읽지 않는다.
5. **`include`는 여러 값을 받는다.** 이미 있는 `bidBoardIncludeSchema`의 꼴(쿼리 값을 배열로 preprocess, 알려진 값 목록, 최대 개수)을
   endpoint마다 허용 값 목록을 받는 공용 schema 함수로 올려(지금 `.max(4)`는 늘린다) 근거를 실을 넷(`business-bid-value`·
   `auction-ledger`·`get-auction-bid-position`·`floor-lines`)만 그것으로 바꾼다. 근거와 무관한 session `operator` 등은 건드리지 않는다. 옛 단일 값도 같은 뜻으로 받는다. 쉼표 구분 문자열은 쓰지 않는다.
   `evidence`와 state-words의 `reason`이 같은 꼴로 들어온다. strict 응답에 key를 더하면 옛 클라이언트가 깨지므로 근거 묶음은 `include`에 `evidence`가
   있을 때만 싣는다. 행 schema에 더하는 묶음 번호 칸도 같다. **서버를 별도 릴리스로 먼저 배포**하고 web·확장을 뒤에 낸다(ADR 0089 결정 7과 같은 순서). 옛 근거 필드는 모든 소비자가
   옮긴 뒤 별도 변경으로 걷되, ADR 0076이 의무로 둔 `learnedPick.models`·`confirmation`은 운영자 화면이 읽으므로 남긴다.
6. **웹의 차트 틀 부품은 근거 값을 필수 prop으로 받는다.** 근거 없는 차트는 타입 오류다. JSX 위치를 보는 lint는 만들지 않는다.
7. **`sufficiency`는 등록된 판정 정책에서만 `enough`·`withheld`가 된다.** `enough`는 발행된 숫자가 decision-support §6의 표본·제외 부담·drift·다봉 gate를 모두 통과했다는 뜻이다(data contract는 발행 전 단계, freshness는 `freshness`가 맡는다). `not-assessed`는 정책이 없거나, 최소 표본은 넘었지만 drift·다봉을 검사할 표본이 모자란 경우다. 최소 표본 미달은 `withheld`(사유 `sample`)다. 정책 없는 숫자는 `not-assessed`다. 정책 문턱은 `cohort_policy_id`·
   `computation_version`에 동결하고 화면 상수로 두지 않는다(decision-support §6). `cohort_policy_id`는 아직 코드에 없어 구현 조각 2가 만든다.
8. **넣는 화면에도 학습 값의 계산 시각 한 줄을 둔다 — 추천안 채택(사장님 2026-12-11).** ADR 0076 결정 8 "사장님 화면에는 값만"을 이 한 줄만큼 부분 대체한다. 넣을
   공고는 그 사업장 학습 값 바로 아래, 확장은 넣기 단추 바로 아래에 결정 2 표의 `value-build` 시각을 `… 계산`으로 그린다. 맞춤 값·물러선 값처럼
   요청 때 계산하는 값에는 그리지 않는다. 근거 줄·성적·버전은 넣는 화면에 여전히 두지 않는다. 모델 이름과 값이 바뀐 때의 `값이 바뀌었어요`+옛 값은
   ADR 0114가 소유하고 이 결정은 그 자리를 바꾸지 않는다 — 이 시각은 지금 보이는 값의 것 하나다. 사장님은 evidence-display §8 질문에
   "지금 답 안 하고는 그냥 추천대로"로 답했다(2026-12-11).

## Consequences

- 계약 변경이므로 `pnpm architecture:check`, `pnpm contracts:check`, `pnpm contracts:python:check`를 check mode로 돈다. dataplane이 근거 값을 내지
  않으면 Python 생성 계약에는 영향이 없을 수 있다 — 구현 조각 1이 확인한다.
- 넣는 화면(넣을 공고·확장)에는 학습 값 아래 `… 계산` 한 줄이 생긴다(결정 8). 응답에 학습 값 시각이 실리므로 화면 조각(evidence-display 조각 7)만 더하면 된다.
- 근거를 화면마다 짓던 글 함수(`computedAtText`·`asOfText`·`windowText`·`rangeText`·`periodText`)와 도움말 복제가 공통 부품으로 줄어든다.
- `include`를 넓히는 일은 여러 endpoint의 query 계약을 바꾼다. endpoint lint(AGENTS 19)와 operation 계약이 함께 바뀐다.
- 확장은 응답에 근거 묶음이 생겨야 기준 시각을 그릴 수 있다. 서버 배포가 확장 배포보다 먼저다.
- 정책 없는 지금은 모든 분석 숫자가 `not-assessed`다. 고객에게 요약 숫자를 내는 차트는 임시 정책 등록을 기다린다(PDR-0022 결정 7).

## Rejected alternatives

- **응답마다 지금 필드를 두고 웹이 맞춘다** — 지금 상태다. 같은 근거를 화면마다 다른 필드에서 읽어 갈라졌다.
- **근거를 별도 endpoint로** — 값과 근거가 서로 다른 시각의 build를 읽을 수 있다. 한 응답의 같은 스냅샷이어야 한다(analysis-common-contracts).
- **서버가 버전 이름 글을 싣는다** — state-words 결정 2(서버는 코드만)와 부딪치고, K2 버전은 달마다 생기는 해시라 코드에 고정된 이름 목록을 둘 수 없다.
- **근거를 값마다 붙인다** — 값이 많은 응답이 커지고 같은 근거가 반복된다.
- **`include=evidence`를 지금 꼴(단일 literal)에 하나 더 얹는다** — 단일 literal이라 기존 `include` 값과 함께 보낼 수 없다.
- **서버가 기간 창을 정하도록 장부 query를 바꾼다** — 사업장 장부 query를 깨는 변경이다. 응답의 기간을 그리기만 해도 화면이 따로 세는 문제는 풀린다.
- **lint로 "차트 옆 근거"를 검사한다** — JSX 위치 검사는 거짓 양성이 많다. 필수 prop 타입이 더 싸고 정확하다.
