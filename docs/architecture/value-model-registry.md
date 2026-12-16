---
id: VALUE-MODEL-REGISTRY
status: active
canonical_for: value-model-list-scores-and-status
last_reviewed: 2026-12-16
review_trigger: value-model-added-or-status-or-score-change
---

# 값 모델 장부

**목표:** 업체마다 그달 성적이 가장 좋은 모델의 값을 확장·사이트 어디서나 똑같이, 어떤 모델이 왜 선정됐는지와 함께 보여 주고, 다음 달에
그 선정이 실제로 맞았는지 숫자로 확인한다.

값 모델(업체가 넣을 값을 고르는 방법)마다 이름, 설명, 종류, 값 단위, 코드 위치, 운영 여부, 성적, 상태를 한 곳에 적는다. 값 모델에 대한
사실은 이 장부가 원천이다. 화면·계약·ADR이 이 표와 다르면 아래 "장부와 어긋나는 문서"에 적고, 구현하는 변경에서 그 문서를 고친다.
결정의 권위는 Accepted ADR에 있다(docs/README.md). 이 장부의 결정은 ADR로 옮기기 전의 사장님 결정이다(#964, #965).

[ADR 0114](../adr/0114-value-model-lifecycle-and-user-choice.md) 결정 1은 모델 등록부를 `packages/contracts`의 상수 하나로 두기로 했다.
그 상수는 아직 없다. 이 장부는 그 상수가 생기기 전까지의 목록이다. 상수가 생기면 id·이름·종류·단계는 상수가 원천이 되고, 이 장부는
성적 출처와 실험실 기록만 남기거나 상수에서 생성한다. 두 곳에 같은 사실을 손으로 적지 않는다(AGENTS 1).

## 사장님 결정 (2026-12-15, 세부 확정 2026-12-16)

1. 모델은 모두 이름과 성적을 공개한다. 어느 쪽을 쓰라는 조언 문구는 넣지 않는다.
2. 업체마다, 달마다 성적 1등 모델을 `이번 달 선정`으로 정하고 그 값을 보인다. 공고마다 값이 다른 모델은 그 공고의 값을 보인다.
   - 성적 기간은 최근 6개월이다. 1등과 2등 차이가 작으면 지난달 선정을 유지한다. "작다"는 1등이 지난달 선정보다 1.5·√(1등 재생 낙찰)건
     이하로 앞선 경우다([ADR 0124](../adr/0124-value-model-month-selection-rule.md), 실험실 전국 확인 달 실측).
3. 기록이 적거나 없는 업체는 전국 성적 1등(지금은 K2)을 선정하고, 이유를 "기록이 적어 전국 1등"으로 적는다. MK2a는 나중 후보로만 남긴다.
   "적다"는 창 6달 가운데 세 모델 성적이 다 있지 않은 달이 있는 경우다(ADR 0124 결정 3).
4. 사용자가 모델을 직접 고르는 기능은 지금 없다. 모델 목록은 보기만 한다.

## 가는 길

M0 장부(이 문서) → M1 서버 한 곳에서 값을 결정하고 확장에 공고 정보를 보임 → M2 V6 이식(ADR 0122, 계산만) → M3 업체·달 성적 → M4 선정 →
M5 목록·선정 표시 → M6 실제 대조(선정이 다음 달에 맞았는지 숫자로 확인).

## 모델 표

성적 출처 약어:

- `REPORT` = 실험실 `F:/Project/eat-bid/data/mechanism/firm-backtest/research-2026-12/stage4-confirm/REPORT.txt`
- `ideas` = 같은 폴더 `lab/ideas.md`
- 코드 위치의 "실험실 …"도 같은 폴더(`research-2026-12/`) 기준이다.

"청솔 15개월"은 개발 8개월 + 뒤 7개월(확인 달 2026-05~11) 재생 낙찰 수, "뒤 7개월"은 확인 달만이다. "전국 배수"는 전국 하한 90% 공고에서
B0 대비 기대 낙찰 비율이다. 표의 숫자는 모두 실험실의 재생 채점이다. 운영 성적은 [ADR 0123](../adr/0123-value-model-firm-month-score-in-dataplane-replay.md)의
업체 재생 성적(`mart.value_model_score`, 모델 b0·k2·v6, 값 받는 업체 전부, 달마다 다시 매김)이 매긴다. 지난 달 K2 줄은 보관 모형을 넣기
전까지 `no-model`이다.

| id | 한 줄 설명 | 종류 | 값 단위 | 코드 위치 | 운영 | 성적 (출처) | 상태 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B0 | 그 업체가 지난 석 달 넣은 공고로 이번 달 값 하나를 고른다 | 규칙 | 업체·달마다 하나 | 운영 `apps/server/src/modules/procurement/application/decide-market-pick.ts`, `domain/market-position-pick.ts` | 있음 | 청솔 15개월 33건 · 뒤 7개월 15건 (ideas 469, REPORT 144) · 전국 1 (기준) | 운영 중. K2 값이 없을 때 대신 나간다 |
| K2 | 전국 공고로 배운 신경망이 공고마다 값을 고른다(업체를 뺀 경쟁 곡선을 읽음) | 신경망 | 공고마다 | 운영 `apps/dataplane/src/eatbid/learned_pick/`, 서버 `decide-learned-pick.ts`, 표 `mart.learned_pick_value` | 있음 | 청솔 15개월 40건 · 뒤 7개월 15건 (ideas 469, REPORT 144) · 전국 1.0656 [1.0617, 1.0696] (REPORT 13) | 운영 중. 지금 모든 등록 업체에 먼저 나간다(ADR 0118). 김해 재생은 B0보다 적다(912 대 1,090, REPORT 22) |
| V6 | B0를 기초금액 대역 × 예상 참여 수 대역 묶음마다 따로 고른다 | 규칙 | 공고마다(묶음 칸마다) | 운영 `apps/server/src/modules/procurement/application/decide-segment-pick.ts`, `domain/segment-position-pick.ts`(ADR 0122). 실험실 `lab/forward/2026-12/methods/V6/methods_segment.py` | 있음(계산·성적) | 청솔 15개월 기록 없음 · 뒤 7개월 18건 (REPORT 144) · 전국 1.0344 [1.0311, 1.0379] (REPORT 12) | 서버가 계산하지만 고객 값에는 쓰지 않는다. 실험실 동결본과 17,732건 같음(ADR 0122). 운영 재생 성적은 dataplane `value_check/segment.py`가 같은 fixture 806건 같음으로 매긴다(ADR 0123). 확인 달 합격 |
| R3 | B0에 같은 달 앞서 공개된 개찰 값을 더한다 | 규칙 | 업체·달마다 하나 | 실험실 `stage2-sameweek/` | 없음 | 청솔 15개월 36건 · 뒤 7개월 15건 (ideas 469·473) · 전국 기대 B0 대비 +2.5%, K2 대비 0.970 (ideas 470) | 탈락. K2 대비 기대 0.970(ideas 51) |
| 전국 규칙 | 업체를 보지 않고 참여 수 구간마다 정한 1순위 자리 | 규칙 | 공고마다(참여 수 구간) | 운영 `apps/server/src/modules/procurement/domain/bid-position-rule.ts` | 있음 | 실험실 장부에서 같은 잣대의 청솔·전국 성적을 찾지 못했다 | 운영 중. B0도 없을 때(기록 문턱 미달, 업체 미연결) 나간다 |
| E1 | K1 신경망과 L1 LightGBM 곡선을 반반 섞는다 | 신경망 | 공고마다 | 실험실 `stage2-learn/` | 없음 | 확인 달 채점 안 함 | 보류(ideas 41) |
| E6 | B0 곡선에 공용 참여 예측 모형의 편차를 0.5배 얹는다 | 규칙+모형 | 공고마다 | 실험실 `stage2-entry/` | 없음 | 확인 달 채점 안 함 | 탈락. V6 위 덧붙임(I-027)으로만 살았고 4단계에서 뺐다(ideas 24·48) |
| H5 | 업체 습관 모형 곡선과 B0를 반반 섞는다(김해) | 규칙+모형 | 공고마다 | 실험실 `stage2-habit/` | 없음 | 확인 달 채점 안 함 | 탈락. 전국은 2단계, 김해는 3단계(ideas 25) |
| L12 | V6의 예상 참여 수를 마감 12시간 전 eaT 투찰 수로 바꾼다 | 규칙 | 공고마다 | 실험실 `lab/` I-032 | 없음 | V6 대비 기대 +1.3%, K2 미만 (ideas 53) | 후보(작음) |
| MK2a | 기록 1~69건 업체에 같은 지역 시장 값을 준다 | 규칙 | 공고마다 | 실험실 `lab/` I-042 | 없음 | 봉인 달 MK2a−S90 +908 [+719, +1,101] (ideas 63) | 1차 판정 통과. 나중 후보로만 남긴다(결정 3: 기록 적은 업체는 지금 전국 1등) |

## 장부와 어긋나는 문서

목록만 남긴다. 고치는 일은 구현 단계(#964의 구현 순서)에서 한다. 자세한 근거는
[`2026-12-15 값이 나오는 곳 감사`](../evidence/product-direction/2026-12-15-value-surfaces-audit.md)에 있다.

- [ADR 0076](../adr/0076-learned-pick-as-recommended-amount-engine.md)
  - 결정 1: "방법 이름은 사장님 화면에 보이지 않는다"가 결정 1과 반대다.
  - 결정 3·7: 켠 업체만 계산하는 스위치가 결정 2와 반대다.
- [ADR 0114](../adr/0114-value-model-lifecycle-and-user-choice.md) (Accepted 2026-12-10)
  - 결정 3: 값 차례가 "사용자 선택 → 업체 추천 → 전국 추천"이다. 결정 4는 사용자가 모델을 고르는 기능을 지금 두지 않고 목록은 보기만 하기로 했다. 첫 단계 "사용자 선택"이 어긋난다.
  - 결정 1: 등록부가 계약 상수다. 이 장부와 원천이 겹친다(위 문단).
  - 모델 이름은 이미 고객 화면에 내기로 했다. 결정 1과 같은 방향이다.
- [ADR 0118](../adr/0118-every-registered-business-gets-its-own-value.md) 결정 1: "K2 → B0 → 전국 규칙" 차례가 결정 2·3(업체·달 선정, 기록 적은 업체는 전국 1등)과 다르다.
- [ADR 0090](../adr/0090-value-models-behind-one-port.md)
  - 결정 3·8: 운영 채점 대상과 모델 목록이 b0·k2뿐이다. 운영에서는 대상 0곳으로 돌지 않는다.
- [PDR-0011](../product/decisions/0011-work-screen-pass-values-per-business.md) 결정 1과
  [state-words](../product/state-words.md) §3.1: 고객 화면에 방법 이름을 내지 않는다는 규칙이 결정 1과 반대다. ADR 0114가 그 규칙 일부를
  이미 대체했는데 state-words 글은 고쳐지지 않았다.
- [값 계산 방법 고르기](../product/value-model-choice.md)(draft): 이름을 잠정 `계산 A/B/C`로 정했다. 이 장부는 모델 id(B0·K2·V6)를 쓴다.
  고객 화면 이름은 ADR 0114 등록부가 정한다.
- 계약 `packages/contracts/src/api/v1/me/bid-board.response.ts`의 `BidBoardValueCell`·`BusinessValue`: 모델 목록·성적·선정 자리가 없다.
- [ADR 0071](../adr/0071-market-seat-and-auction-amount-assignment.md): 시장 자리·공고당 한 계정 규칙이 Accepted로 남아 있다. ADR 0089
  결정 3이 이미 판정에서 뺐다.

## 고치는 법

- 모델을 더하거나, 상태를 바꾸거나, 운영에 들이면 같은 변경에서 이 표의 줄을 고친다.
- 성적 숫자는 출처 파일과 줄을 함께 적는다. 운영 채점(ADR 0090 결정 8)이 돌기 시작하면 그 build 번호와 기간으로 바꾼다.
