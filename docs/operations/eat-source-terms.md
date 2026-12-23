---
id: EAT-SOURCE-TERMS
status: active
canonical_for: eat-source-terms-and-blocking-response
last_reviewed: 2026-12-10
review_trigger: eat-terms-change-collection-rate-change-or-extension-permission-change
---

# eaT 약관과 차단 대응 — 우리가 eaT에서 하는 일과 하지 않는 일

eatbid는 eaT(학교급식 전자조달, `ns.eat.co.kr`) 위에 서 있다. eaT가 우리 수집을 막거나 약관 문제를 제기하면 사업이
멈춘다. 이 문서는 **우리가 eaT에서 무엇을 하고 무엇을 하지 않는지를 코드와 결정에서 근거를 들어** 정리하고, 막혔을
때 할 일을 적는다. 법률 판단이 아니다.

> **아직 하지 않은 일:** eaT 이용약관과 `robots.txt` 원문을 읽고 아래 사실과 대조한 기록이 저장소에 없다. 대조는 사람이
> 원문을 읽고 날짜와 함께 §4에 적는다. 그 전까지 이 문서의 "근거"는 우리 쪽 사실이며 eaT가 허락했다는 뜻이 아니다.

## 1. 수집(dataplane) — 로그인 없이 공개 화면이 부르는 주소만

| 사실 | 근거 |
|---|---|
| 로그인하지 않은 공개 화면이 부르는 조회 주소만 부른다. 사용자 계정·세션으로 수집하지 않는다 | `apps/dataplane/src/eatbid/source/eat/` |
| 동시 호출 상한을 클러스터 한 곳에서 정한다: 정시 수집 1, 결과 수집 1, 재대조 2, 과거 백필 8 | `infra/base/workflows/semaphore.yaml` |
| 새 공고는 매일 24시간 10분마다, 개찰 결과는 매일 24시간 5분마다 묻는다. 목록은 다 읽고 상세는 바뀐 공고만 부른다. 상세를 뺀 하루 호출은 평시 약 860~1,300회, 성수기 최대 약 3,900회다(계산한 값) | `infra/base/workflows/poll-open.yaml`·`poll-results.yaml`, ADR 0133 |
| eaT가 403·429를 돌려주면 다시 시도하지 않고 보류를 건다. 보류는 15분에서 24시간까지 늘고 그동안 정시 수집도 eaT를 부르지 않는다 | ADR 0055, [`collection-runbook.md`](collection-runbook.md) §4.6 |
| 받은 응답은 원본 그대로 R2에 보존하고 다시 해석할 때는 eaT를 부르지 않는다(replay) | AGENTS 1·3, [`collection-runbook.md`](collection-runbook.md) §1.2 |
| 요청 머리의 `User-Agent`는 일반 크롬 브라우저 문자열이다 | `http_client.py`의 `USER_AGENT_HEADER` |

마지막 줄은 약관 대조 때 먼저 볼 자리다. 자동 수집임을 밝히는 식별 문자열을 써야 하는지는 원문에 달려 있다.

## 2. 브라우저 확장 — 사용자 자신의 eaT 화면을 읽고, 누를 때 금액 칸 하나만

확장은 사용자 PC의 크롬에서 사용자가 연 eaT 화면 옆에 사이드 패널로만 뜬다(ADR 0078). 투찰은 언제나 사용자가 eaT에서
공동인증서로 서명해 한다.

| 하는 일 | 근거 |
|---|---|
| 사용자가 연 eaT 화면의 공고번호·로그인 업체·판정·금액 칸을 **읽는다** | `apps/extension/src/eat-adapter/` |
| 사용자가 단추를 누를 때만 eaT 입찰금액 칸 **하나**에 우리 금액을 넣고, 넣은 뒤 다시 읽어 보인다 | ADR 0077 결정 1~5 |

| 하지 않는 일 | 지키는 장치 |
|---|---|
| 입찰 단추·확인창·인증서 창·저장 주소(`saveEftPrc*.do`)를 부르지 않는다 | 빌드 산출물 금지 검사 `apps/extension/scripts/forbidden-scan.mjs`(걸리면 zip이 만들어지지 않는다) |
| eaT 화면의 단추를 누르거나 폼을 제출하거나 합성 클릭을 만들지 않는다 | 같은 검사의 content script 규칙 |
| eaT 서버로 요청을 보내지 않는다(Nexacro `transaction` 호출 금지). 투찰 시도로 기록되는 `DO_EFT_YN=Y`를 쓰지 않는다 | 같은 검사 |
| eaT 쿠키로 요청할 수 있는 host 권한을 받지 않는다. 확장의 host 권한은 우리 사이트 하나다 | `apps/extension/wxt.config.ts`의 `host_permissions` |
| 여러 공고를 한 번에 채우거나 사용자 없이 돌지 않는다 | ADR 0077 "자동 투찰은 경계 밖" |
| eaT 화면에서 읽은 원문·사업자번호를 우리 서버로 보내지 않는다. 사업자번호는 등록 목록과 맞추는 데만 쓴다 | `apps/extension/src/background/panel-requests.ts`의 schema 확인 |

정확히 말하면 확장은 "읽기만"이 아니다 — 사용자가 누를 때 금액 칸 하나를 채운다. 대외 설명에서도 이렇게 말한다.

같은 IP에서 서로 다른 공급사가 같은 입찰에 들어가면 eaT가 이용정지를 거는 규정이 있다. 확장은 투찰을 하지 않으므로
이 규정의 주체는 언제나 사용자다. 다만 한 PC에서 여러 업체를 다루는 손님에게는 이 규정을 먼저 알린다.

## 3. 막혔을 때

1. **수집이 403·429로 막힘:** 보류가 자동으로 걸리고 `source-hold` 경보가 온다. 재시도하지 않는다.
   [`collection-runbook.md`](collection-runbook.md) §4.6대로 응답 원본을 보고, 우리 요청량이 원인이면 상한·주기를 줄여
   릴리스한다. 보류를 손으로 풀지 않는다.
2. **eaT 화면이 바뀌어 확장이 잘못 읽음:** 확장은 칸을 못 찾으면 넣지 않고 복사만 남긴다. 잘못 넣는 사고면 고친 새
   버전을 스토어에 올린 뒤 서버의 최소 버전 스위치로 옛 버전을 멈춘다([`incident-runbook.md`](incident-runbook.md) §5.1).
3. **eaT 운영기관이 연락해 옴:** 위 §1·§2의 표가 우리 설명의 근거다. 요청이 있으면 수집 주기를 낮추거나 멈추는 것은
   git 한 줄(예약 정지, [`collection-runbook.md`](collection-runbook.md) §4.3.3)로 바로 할 수 있다. 확장 쪽은 최소 버전
   스위치로 새 요청을 멈출 수 있다.

## 4. 원문 대조 기록

| 날짜 | 본 원문 | 대조 결과 | 확인한 사람 |
|---|---|---|---|
| (아직 없음) | eaT 이용약관, `https://ns.eat.co.kr/robots.txt` | | |
