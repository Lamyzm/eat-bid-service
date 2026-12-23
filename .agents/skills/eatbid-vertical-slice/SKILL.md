---
name: eatbid-vertical-slice
description: versioned API, 서버 module, database adapter와 선택적 Next.js consumer를 가로지르는 Eatbid 첫 기능 또는 다음 end-to-end 기능을 추가할 때, 서버·dataplane 코드의 구조를 리뷰하거나 기능 폴더로 옮길 때 사용한다.
---

# Eatbid 수직 슬라이스

기존 modular monolith 경계를 따라 관측 가능한 사용자 동작 하나를 전달한다. 빈 계층을 미리 만들거나 인접 모델을 추측으로 재설계하지 않는다.

## 좁게 시작하기

1. root `AGENTS.md`, `ARCHITECTURE.md`와 관련 아키텍처 절을 읽는다.
2. 커밋 전에 GitHub issue, 그 번호를 단 가지와 의도한 owned path를 확인한다.
3. 입력 하나, 성공 결과 하나와 예상 실패 상태를 적는다.
4. 파일이나 dependency 이름을 정하기 전에 가장 가까운 기존 slice를 추적한다.

동작이 아키텍처 경계를 바꾸면 먼저 멈추고 관련 ADR을 갱신하거나 supersede한다.

## 권위에서 adapter 순서로 구현하기

동작에 필요한 단계만 사용한다.

1. **공개 계약** — `packages/contracts`에 versioned Zod request/response와 안정적인 operation metadata를 정의한다. bigint ID는 범위가 제한된 decimal string으로 인코딩하고 입력과 출력을 모두 검증한다.
2. **Domain/application** — 실제 불변식을 소유할 때만 framework-free identity나 policy를 추가한다. 목적별 port와 use case를 정의하고 예상 가능한 실패를 typed error로 만든다. 내부 record는 DB row도 HTTP DTO도 아니다.
3. **Infrastructure** — Drizzle로 port를 구현한다. driver type과 row mapping은 adapter 안에 둔다. 권위 있는 `core`/`mart` 사실만 조회하고 누락된 provenance나 `unknown` 값을 만들어내지 않는다.
4. **Presentation** — Nest controller는 parse, 경계 변환, `EffectRunner`를 통한 단일 use case 호출, response schema serialization, Problem Details error mapping만 담당한다.
5. **Composition/OpenAPI** — 기능 폴더의 `<기능>.module.ts`가 controller, use case와 자기 adapter를 등록하고 모듈은 그 기능 모듈을 import만 한다(ADR 0131). 두 번째 runtime이나 transport를 만들지 않고 결정적인 OpenAPI artifact를 연결한다.
6. **Web consumer(요청된 경우)** — export된 Zod schema로 server JSON을 검증하고 안정적인 TanStack `queryOptions`를 노출하며 ID를 문자열로 유지한 뒤 loading/error/unknown/success 상태를 명시적으로 render한다.

## 지름길 금지

- `InferSelectModel`, Drizzle row, application record를 공개 DTO로 노출하지 않는다.
- 반복 필요가 입증되기 전에 generic repository, 형식적인 CQRS class, custom query hook, barrel, 새 module을 만들지 않는다.
- Next Route Handler proxy를 두 번째 API 진실 원천으로 추가하지 않는다. Nest API를 사용하고 same-origin proxy가 필요하면 별도 platform 결정으로 다룬다.
- 측정된 필요 없이 Kafka, microservice, cache, search service, scheduler를 추가하지 않는다.
- organization subtype, label, address, composite string을 identity로 만들지 않는다.

## 서버 구조 리뷰

서버나 dataplane 운영 코드를 바꾼 PR은 **구현하지 않은 리뷰어**가 이 절과 [`ext-toss-frontend-fundamentals`](../ext-toss-frontend-fundamentals/SKILL.md)를 읽고 여섯 칸에 답한다. 화면 코드의 구조 리뷰([`eatbid-component-design`](../eatbid-component-design/SKILL.md))와 같은 네 기준을 서버 코드에 맞춘 것이다.

| 칸 | 묻는 것 | 보는 법 |
| --- | --- | --- |
| 폴더를 지울 때 고칠 바깥 파일 | 바꾼 기능 폴더를 지우면 바깥 운영 파일을 몇 개 고치나. 조립 파일 말고 더 있으면 왜인가 | 응집도 FF-C1, ADR 0131 결정 2·5. 공개 계약·OpenAPI·화면과 시험은 따로 센다 |
| 요청 하나를 따라 읽는 길 | controller에서 SQL까지 가는 동안 받은 값을 넘기기만 하는 함수나 파일이 있나. 한 함수에 판정·조회·변환이 섞였나 | 읽기 쉬움 FF-R7·FF-R3·FF-R4 |
| 이름과 반환의 약속 | 같은 종류(reader, use case, presenter)가 같은 모양을 돌려주나. 캐시, 장부 쓰기, 외부 호출처럼 숨은 동작이 이름이나 자료형에 드러나나 | 예측 가능성 FF-P1~P3. 예상한 실패는 typed error로 드러낸다 |
| 바뀌는 까닭 | use case나 reader 하나가 서로 다른 까닭으로 바뀌는 일을 함께 맡나. transaction 하나에 상관없는 쓰기가 묶였나 | 결합도 FF-K1 |
| 함께 쓰는 코드의 자리 | `shared/`에 올린 것을 두 기능 이상이 쓰나. 함께 고쳐야 맞는 값이 두 곳에 있나. 모양만 비슷한 코드를 합쳤나 | FF-C2·FF-K2, ADR 0131 결정 4 |
| port의 값 | 새 port나 DI 토큰이 구현 하나를 그대로 감싸기만 하나. 지우고 바로 불러도 계층 방향과 시험이 그대로면 필요 없는 것이다 | ADR 0016, ADR 0131 결정 3 |

- 칸은 `통과`, `고침`, `해당 없음 — 까닭` 가운데 하나로 시작하고, 지적은 `파일:줄`과 카드 ID(`FF-…`)를 함께 적는다.
- 바깥 파일 칸은 `N곳`으로 적는다. 서버는 `node tools/architecture/check-server-boundaries.mjs --folders`가 기능 폴더마다 세어 준다. 기능 폴더를 새로
  만들거나 옮겼으면 전과 뒤를 나란히 적는다: `고침 — auction-item-cells 3곳에서 1곳`.
- SQL, 조건, 함수 본문만 바꾼 PR은 `- 구조 변경: 없음 — 까닭` 한 줄이면 된다. diff에 새 파일, import, 함수, port, 주입이 있으면
  게이트(`tools/agent-workflow/server-structure-review.mjs`)가 그 한 줄을 받지 않는다. 게이트는 기록이 있는지만 보고, 구조는 리뷰어가 판정한다.
- 네 기준은 서로 부딪힌다. 카드 ID만으로 고칠 까닭을 입증하지 않는다. 고친 뒤 오가는 파일이 늘면 그대로 두고 까닭을 적는다.
- dataplane은 `기능 폴더`를 `패키지`로, `controller`를 `CLI 단계`로, `조립 파일`을 `composition.py`와 `cli/main.py`로 바꿔 읽는다. `ingest`, `source`처럼
  모든 수집이 지나는 단계 패키지는 지우는 단위가 아니므로 첫 칸에 `해당 없음 — 단계 패키지`라고 적는다.

## 완료 전 증거

계약 edge case, domain 불변식, use-case 성공·실패, 필요한 PostgreSQL adapter mapping, Nest HTTP와 Problem Details, OpenAPI drift, 실제 web 상태 전환을 테스트한다. 테스트 제목은 한글 음절을 포함해야 한다.

좁은 테스트부터 실행한 뒤 `pnpm architecture:check`, `pnpm test:quality`, `pnpm contracts:check`, `pnpm contracts:python:check`를 실행한다. 영향받는 package의 typecheck, lint, build도 추가한다.
