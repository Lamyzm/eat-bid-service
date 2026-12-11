---
id: RULES-VALUE
status: active
canonical_for: current-rules-recommended-value
last_reviewed: 2026-12-11
review_trigger: value-decision-or-value-code-change
---

# 값 — 지금 규칙

추천 투찰 값(이하 "값")에 대해 **지금 운영 코드가 하는 일**만 적는다. 줄마다 근거 꼬리표가 있고, 왜 그렇게 정했는지는 꼬리표의
ADR·장부 항목을 읽는다. 시각·문턱 같은 숫자는 베끼지 않고 그 값을 가진 파일을 적는다. 이 장과 ADR이 다르면 이 장이 지금 사실이고,
장부와 이 장이 다르면 장부가 맞다(ADR 0120).

경로 약어: `S/` = `apps/server/src/modules/procurement/application/`, `E/` = `apps/server/src/modules/entitlement/application/`.
기준 코드: `origin/main` e6906e63(2026-12-11).

## 1. 값은 누구에게 나가나

1.1 이용권이 살아 있는 계정의 활성 등록 사업장은 모두 자기 업체의 값을 받는다. [OD-20261211-1 · ADR 0118]
1.2 판정은 "지금이 그 계정 이용권 기간 안인가" 하나다. 자리(seat)·공고 배정·지정 업체는 판정에 쓰지 않는다. [ADR 0089 · ADR 0118]
    코드: `E/auction-amount-access.ts`(`CheckAuctionAmountAccess.forWorkspace`), `S/decide-business-value.ts`
1.3 같은 사업장의 같은 공고 값은 어느 계정에서 봐도 같다. 계정을 넘어 빼거나 고르지 않고, 집 안 조율은 없다. [ADR 0118]
1.4 이용권을 읽지 못하면 값을 닫는다(화면은 계산 안 됨). [ADR 0089]
1.5 공고 하나를 여러 고객이 받는 것을 막지 않는다. [ADR 0089 · OD-20261211-1]

## 2. 어떤 공고에 값을 내나

2.1 하한율 90% 공고에만 값을 낸다. 88% 공고는 이용권과 상관없이 값 칸만 비고, 목록·분석은 90% 공고와 똑같이 보인다. [OD-20261211-3 · ADR 0089]
2.2 사업장 칸은 하한율 → 기초금액 → 이용권 순서로 거른다. 기초금액이 없으면 계산 안 됨이다. [ADR 0089 · ADR 0118]
    코드: `S/decide-business-value.ts`(`businessValueFor` 앞부분)
2.3 학습 값은 마감 전·기초금액 있음·취소 아님·하한 90%·최신 개정본인 전국 공고 전부에 대해 미리 계산한다. [ADR 0076 · ADR 0115]
    코드: `apps/dataplane/src/eatbid/learned_pick/reader.py`
2.4 지난 기간(결과·성적·복기)의 eatbid 값은 이용권 없이도 보인다. 이용권이 필요한 것은 앞으로 넣을 공고의 값뿐이다. [OD-20261211-2]
    상태: 결정만 있고 지난 값 채우기는 별도 issue다(ADR 0118 관련 작업).

## 3. 사업장 칸에 들어가는 값의 순서

3.1 그 업체의 학습 값(K2) → 없으면 그 업체 혼자의 이번 달 맞춤(B0) → 그래도 없으면 전국 규칙 1순위. [ADR 0118]
    코드: `S/decide-business-value.ts`(`businessValueFor`, `ruleValueOf`), `S/decide-learned-pick.ts`(`lookupOf`, `firmCellOf`)
3.2 값은 업체마다 따로 계산한다. 모형은 전국 공용 하나이고 업체마다 다른 것은 그 업체의 기억이다. [OD-20261211-4 · ADR 0118]
3.3 기억이 문턱보다 적은 업체(새 업체)는 K2·B0가 없어 전국 규칙 값을 받는다. 처음 넣는 품목은 그 업체의 다른 품목 기억으로 K2를 낸다. [OD-20261211-4 · ADR 0076]
    문턱: `apps/dataplane/src/eatbid/learned_pick/grid.py`(`MINIMUM_ROUNDS`)
3.4 K2를 계산한 뒤 공고의 K2 입력 열이 정정공고로 바뀌면 그 공고는 B0로 물러선다. [ADR 0076 · ADR 0118]
    코드: `apps/server/src/modules/procurement/infrastructure/drizzle/learned-pick-queries.ts`
3.5 넣을 공고 화면과 확장은 같은 함수로 같은 값을 받는다. [ADR 0115 · ADR 0118]
    코드: `S/get-business-bid-value.ts`

## 4. 값은 언제 계산되나

4.1 K2 값은 정해진 회차에 build를 통째로 다시 만들어 한 번에 바꾼다. 공고 사건이 값을 잇지는 않는다. [ADR 0076 · ADR 0115]
    시각: `infra/base/workflows/learned-pick-values.yaml`의 `schedules`
4.2 모형은 달마다 다시 학습하고 이어서 값을 계산한다. [ADR 0076]
    시각: `infra/base/workflows/learned-pick-train.yaml`
4.3 B0와 전국 규칙은 서버가 요청 때 계산한다. [ADR 0118]
4.4 학습 값을 내는 대상은 이용권 계정의 업체로 이어진 등록 사업장 전부다. [ADR 0118]
    코드: `packages/db/src/schema/app/learned-pick-value-targets.ts`

## 5. 값을 어떻게 보이나

5.1 사장님 화면은 기초금액 대비 %를 크게 보이고 사정률을 앞세우지 않는다. 원 금액은 주 값이 아니다. [OD-20261117-2 · ADR 0074]
    코드: `apps/web/src/app/(workspace)/work/_bid-values/utils/server-values.ts`
5.2 금액은 저장하지 않는다. K2는 배수를 저장하고 요청 때 지금 기초금액·하한율로 금액과 %를 만든다. 나누어떨어지지 않는 값을 지어내지 않는다. [ADR 0066 · ADR 0076]
5.3 응답은 근거(모형 판, 기억 수, 물러선 까닭)를 함께 싣는다. [ADR 0062 · ADR 0076]
5.4 고객용 글에 "우리 값이 더 낮다·마진이 얇으면 손해" 같은 경고를 쓰지 않는다. [OD-20261210-3]

## 6. 확장이 값을 쓰는 방식

6.1 값을 주는 주 경로는 eaT 옆 브라우저 확장이다. [OD-20261206-2 · ADR 0078]
6.2 확장은 사용자가 누를 때만 eaT 입찰금액 칸 하나를 채우고, 채운 뒤 다시 읽어 대조한다. 제출·서명은 사용자가 한다. [ADR 0077]
6.3 열린 eaT 화면의 공고번호가 같고 우리 금액이 eaT 기초가격에서 같은 올림식으로 나올 때만 채우기를 켠다. [ADR 0077]
    코드: `apps/extension/src/judge/amount-fill.ts`
6.4 자동 투찰은 만들지 않는다. [ADR 0077]

## 7. 기록과 성적

7.1 화면에 보인 값은 장부에 남긴다. 장부 쓰기가 실패해도 응답은 나간다. [ADR 0068]
    코드: `S/decide-business-value.ts`(`businessValueLedgerEntries`)
7.2 복기 장부의 몫은 개찰한 달에 이용권이 있었는가로 가른다(지정 이력은 보지 않는다). [ADR 0118]
    코드: `S/auction-ledger-row.ts`(`insidePass`, `ledgerShareOf`)
7.3 b0·k2의 재생 성적을 운영자가 정한 확인 대상에 대해 만든다. [ADR 0090]
    시각: `infra/base/workflows/value-check-replay.yaml`
7.4 성적은 그 업체가 넣은 공고 안에서 달마다 실제 낙찰과 우리 값을 견준다. [OD-20261205-1]

## 정했지만 아직 코드에 없는 것

아래는 Accepted·Proposed 기록에 있지만 지금 코드에 없다. 구현되면 위 규칙으로 옮기고, 버리면 그 기록을 내린다.

- 값 모델 등록부·수명주기·사업장마다 사용자가 모델을 고르는 순서(사용자 선택 → 업체 추천 → 전국 추천). 지금은 늘 3.1 순서다.
  [OD-20261210-1 · ADR 0114]
- 모든 모델 값을 그림자로 남기기, 처음 보인 값 고정, 모델 바꾸기 승인, 판정 통과 모델만 내기. 지금은 회차마다 K2 값이 바뀔 수 있다.
  [ADR 0090 · ADR 0114]
- 공고 사건이 값을 잇는 계산, 공고 단위 값 원장, 하루 재대조. [ADR 0115]
- 내 자리에 걸린 공고에만 값을 내기. [ADR 0116 · PDR 0029] (둘 다 Proposed, #783)
- 계정 하나에 값 받는 사업장 하나를 기본으로 두는 등록 제한. 1.1과 함께 "등록 수는 제한하고 등록된 것은 모두 받는다"로 읽었고
  사장님 확인은 아직이다. [OD-20261211-6]

## 코드와 문서가 어긋나 고칠 곳

- `S/get-my-bid-board.ts`·`S/find-auction-bid-position.ts`의 모듈 주석은 "시장 자리가 맡은 줄에만"이라 적지만 판정은 이용권이다.
- 공고 상세용 `bid-position` 경로(`S/find-auction-bid-position.ts`)는 88% 공고에도 전국 규칙 값을 내고 계정 단위 맞춤을 쓴다. Web에서
  부르는 곳이 없어 걷을 후보다.
- `docs/architecture/runtime-and-deployment.md`와 감시 기대(`apps/dataplane/src/eatbid/monitoring/expectations.py`)는 값 계산 회차를
  저녁 두 번으로만 적는다. 실제 예약은 4.1의 파일이 정한다.
- `packages/db/src/schema/mart/value-model-score.ts` 주석이 가리키는 contracts `valueModelIds`는 없다.

## 바뀐 기록

- 2026-12-11 처음 씀(#844). 0076·0089·0090·0093·0114·0115·0118과 코드를 대조했다. 0093은 0118과 부딪쳐 Deprecated로 내렸다.
