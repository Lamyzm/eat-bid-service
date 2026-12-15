---
id: PRODUCT-EXTENSION-NEXT-PLAN
status: draft
canonical_for: extension-next-version-plan
last_reviewed: 2026-12-16
review_trigger: extension-panel-state-or-eat-screen-change
---

# 확장 다음 버전 기획 — eaT 옆 읽기 전용 도우미 (#565)

결정은 [PDR-0023](../decisions/0023-extension-panel-per-eat-screen.md)(Proposed)이 소유한다. 이 문서는 그 결정의 까닭과 사용자 흐름,
조사를 적는다. 화면·계약·구현 순서는 [`spec.md`](spec.md)에 있다. 지금 확장의 동작은 [`apps/extension/README.md`](../../../apps/extension/README.md)가
정본이다.

패널에 어느 공고·어느 사업장 값인지와 이번 달 선정 모델을 더하는 기획은 [`panel-model-and-context.md`](panel-model-and-context.md)(#967)에 있다.

## 1. 가치 — 한 문장

**사장님이 eaT에서 공고를 열어 넣는 그 자리에서, 값을 믿고 넣을지 판단할 재료를 같이 보인다.**

지금 패널은 값 하나다. 제품 정의(2026-12-07, #281)의 결정 넷 가운데 어느 것도 돕지 않는다. 그 넷은 값을 믿을지, 값과 다르게 넣을지,
경쟁 상황, 내 성적이다. 사이트에는 재료가 있지만 사장님은 공고마다 사이트를 열지 않는다. 투찰은 언제나 eaT에서 일어나고, 우리 화면의
값어치는 eaT가 주지 않는 것에 있다. 그런 것으로는 기관의 지난 낙찰, 개찰 결과와 내 값 비교, 낙찰 업체가 누구인지가 있다.

이번 버전이 **하지 않는 것**:

- eaT에 쓰기를 늘리지 않는다. 금액 칸 채우기는 ADR 0077의 다섯 조건 그대로이고 이 기획은 그것을 바꾸지 않는다.
- eaT에 요청을 늘리지 않고, eaT에서 새로 읽는 값도 없다. 공고번호, 로그인 업체, 넣을 수 있음 판정, 넣은 금액은 #270·#272가 이미 읽는다.
  그래서 개인정보처리방침과 스토어의 데이터 공개 항목은 바뀌지 않는다. 다만 패널이 보이는 것(학교 지난 낙찰·개찰 결과)이 늘어
  `STORE.md`의 기능 설명·권한 사유는 구현 2에서 고친다.
- 자동 투찰, 여러 공고 한꺼번에 채우기, 저절로 채우기는 없다.
- eaT 목록 화면에 덧그리지 않는다.

## 2. 참고 조사

전문(사례 표·API·스토어 정책 출처): [`research.md`](research.md)(2026-12-10, 서브에이전트 딥서치). 대부분 리뷰·공식
문서·스토어 목록으로 확인했고 직접 설치해 본 것은 없다. 아래는 결정에 쓴 것만 옮긴다.

| 사례 | 그들의 풀이 | 우리에게 옮길 것 | 가져오지 않을 것 |
|---|---|---|---|
| Honey 가격 이력 | 상품 화면에서 "가격 변동 N회" 한 줄 → 누르면 30~120일 그래프 | 지난 낙찰은 제목 한 줄(접힘) + 최근 3줄, 그래프는 사이트로 | 쿠폰 자동 넣기, 제휴 링크 주입(2025-03 스토어 제휴 정책 개정을 부름) |
| Keepa | 아마존 상품 상세에만 가격 차트, 목록에는 없음 | 목록에는 아무것도 덧붙이지 않음 | 남의 화면 안에 차트 끼우기 |
| Apollo(LinkedIn) | 목록 지원을 접고 "상세에서 쓰라"고 안내 | 목록은 `eaT 공고 상세를 열어 주세요` 하나 | 남의 사이트 페이지를 긁어 모으는 기능 |
| ZoomInfo·Lusha | 보는 것은 열고 내보내기에서 벽. Lusha는 권한을 도메인 몇 곳만 먼저 요청 | 권한은 좁게(우리는 사이트 origin 하나 + eaT content script) | 열람 무료 모델(우리는 계약 업체에만) |
| Rakuten·Capital One Shopping | 사이트에 들어가면 팝업으로 끼어듦 → 잦아서 습관적으로 닫힌다는 평 | 패널은 사장님이 연 것 안에서만 바뀐다 | 들어가자마자 끼어들기 |
| BidEasy·나라장터 딥링크·비드메이트(나라장터) | g2b 화면 위 오버레이, 목록 행마다 단추 끼우기, 사정률 값을 가운데 | 값이 첫 숫자라는 위계 | 오버레이·행 단추(화면이 바뀌면 깨지고 투찰 화면 위에 남의 칸이 생김) |

크롬 사이드 패널 API 사실(공식 문서): `sidePanel.open()`은 사용자 제스처 안에서만 부를 수 있다. 탭·사이트별로 `setOptions({tabId, enabled})`로
켜고 끈다. 패널 폭은 확장이 정할 수 없다. 사용자가 끌어 조절하며 최소 폭은 공식 문서에 없고 비공식 출처마다 320px 또는 360px이다.
그래서 시안과 구현은 **360px에서 첫 화면에 머리·값·넣기·접힌 지난 낙찰 줄이 들어가는지**를 기준으로 본다.

스토어 정책 사실: 웹 페이지 내용 읽기는 사용자 데이터로 취급돼 공개가 필요하다. 최소 권한, 단일 목적을 지켜야 한다. 이번 버전은 읽는
값과 권한이 그대로라 `STORE.md`의 데이터 공개 항목은 바뀌지 않는다(기능 설명은 구현 2에서 고친다). 남의 사이트 스크래핑만 따로 다루는 조항은 이번 조사에서 확인하지 못했다.
eaT 약관의 화면 읽기 조항도 아직 확인하지 않았다(#227 "안 정한 것"). 약관은 명세 §7 "사장님 확인"에 남긴다. 스토어 쪽은 이번 버전이
읽는 값·권한을 바꾸지 않아 따로 묻지 않는다.

eaT 전용 확장은 검색에서 찾지 못했다. 나라장터 쪽은 BidEasy(2026-05 출시), 나라장터 딥링크, 비드메이트, 오픈보조금 넷이다.

## 3. 사용자 흐름

사장님(아버님·할아버님)은 성수기에 열린 공고 수십 건을 하루에 몰아서 넣는다. eaT 내공고현황 목록에서 공고를 두 번 눌러 상세를 열고,
맨 아래 입찰정보에 금액을 넣고, 동의 넷에 체크한 뒤 공동인증서로 서명한다. 패널은 오른쪽에 열어 둔다.

### 3.1 화면마다 패널이 돕는 판단

| eaT 화면 | 지금 패널 | 다음 버전 | 돕는 판단 |
|---|---|---|---|
| 내공고현황·전체공고현황 목록, 공개 입찰공고 목록 | `eaT 공고 상세를 열어 주세요` | 그대로 | — |
| 열린 공고 상세, 아직 안 넣음 | 업체 → 값 → 넣기·복사 | 머리에 학교·공고번호 + 접힌 `이 학교 지난 낙찰` | 맞는 공고인지, 값을 믿을지 |
| 열린 공고 상세, 이미 넣음 | 위와 같음(넣은 금액은 #272가 서버에만 남김) | 앞 조건 둘(넣은 금액 데이터 확인·사장님 확인 1) 뒤에 내 값이 주 숫자, 넣기 단추 없음 | 내가 넣은 것이 맞는지 |
| 마감·개찰된 공고 상세 | `아직 계산 전이에요`(규칙대로지만 도움 안 됨) | `개찰 결과` 판(맨 위에 결과 다섯 말, 거리 줄, 집 안 다른 사업장 줄) 또는 `eatbid에 개찰 결과가 아직 없어요` | 내 결과 |
| eaT 아닌 탭 | `eaT 공고 아님` | `eaT 공고 상세를 열어 주세요`(state-words가 둘을 하나로) | — |

### 3.2 열린 공고 상세 — 한 건을 넣는 흐름

1. 사장님이 공고를 연다. 패널 맨 위에 학교 이름(크고 진하게)·공고명·공고번호, 그 아래 값 판에 업체 이름과 eatbid 값(기초금액 대비 %)을
   보인다. 업체 이름을 값과 한 판에 묶어, 같은 공고를 집 안 다른 사업장으로 다시 열었을 때 값이 바뀐 것을 놓치지 않게 한다. 하루 수십 건을 넣다 보면 탭이 바뀌거나 eaT가 늦게 그려 앞 공고의 패널이 남을 수 있다. 학교 이름과 공고명(같은 학교의 품목별
   공고를 가른다)을 보고 맞는 공고인지 안다.
2. 넣기·복사 아래 `이 학교 지난 낙찰` 한 줄이 접혀 있다(건수는 두지 않는다, 명세 §3.1). 보고 싶을 때 누르면 이 공고와 하한율이 같은 최근
   낙찰 세 줄이 열 머리(`개찰일 · 낙찰 업체 · 낙찰 값`)와 함께 펼쳐진다. 이 계정의 사업장이 땄으면 상호 옆에 `내 사업장`이 붙는다.
   공고를 옮기면 다시 접힌다.
3. 줄을 누르면 사이트 공고 상세가 열린다(eaT 창과 따로 띄운 사이트 창 하나를 다시 써 창이 쌓이지 않고, eaT 창의 패널은 그대로다). 판 맨 아래 `이 학교 전체 낙찰`은 사이트 학교 화면(하한율로 거르지 않은 전체)을 연다. 낙찰 업체 상세(#554)가 생기면
   상호가 그 링크가 된다.
4. `{업체} 금액 칸에 넣기`를 누르거나 직접 친다(ADR 0077). 그 뒤는 지금과 같다.

판의 줄은 사이트 학교 화면과 같은 장부(`getOrganizationAuctionLedger?include=winner`, #307)의 줄이다. 확장은 그 줄을 이 공고의 하한율로
거르고 최근 셋을 자를 뿐 따로 세지 않는다(AGENTS 7: 사실에서 재현 가능). 하한율로 거르는 까닭: 88%와 90% 공고의 낙찰은 2%p쯤 떨어져 있어
섞으면 "최근 낙찰"이 값과 동떨어져 보인다. 다만 PDR-0007이 비교 집단에 요구하는 조건(하한율·낙찰방식·명단 범위) 중 하한율 하나만
거르므로 이 판은 비교 집단이 아니라 최근 결과 몇 줄이고, 숫자 범위·평균을 두지 않는다. 같은 하한율 안에도 낙찰방식 코드가 갈리고
(EAT-200) 장부에 그 칸이 없어서, 판은 거르는 조건을 `같은 낙찰방식`처럼 이름으로 내세우지 않는다. 학교 화면의 조건(품목 등)이 #563에서 바뀌면 패널도
같은 장부를 따라 바뀐다.

**기본으로 접는 까닭.** 하한선 위치는 규칙의 추첨과 구별되지 않았다(PDR-0009). 최근 세 줄이 우연히 모두 값보다 높게 보이면 사장님이
값을 올려 낙찰을 놓칠 수 있다. 판은 보고 싶을 때만 펼치는 재료로 둔다.

### 3.3 끝난 공고 상세 — 결과를 보는 흐름

1. 사장님이 내공고현황에서 진행상태가 `개찰`·`낙찰`인 공고를 연다.
2. 패널에 `개찰 결과` 판이 보인다. 첫 줄은 지금 eaT에 로그인한 사업장 상호다. 그 아래 결과가 큰 글자 하나로 있다(사이트 결과 화면과
   같은 다섯 말과 같은 판정 순서). 결과의 주인은 집 단위로 고른다. 집 안 다른 사업장이 땄으면 그 사업장의 `낙찰`이, 아니면 이 사업장이
   넣었을 때 이 사업장의 결과가, 이 사업장이 안 넣고 다른 사업장만 넣었으면 그 사업장의 결과가 큰 글자가 된다. 주인이 다른 사업장이면
   큰 글자 바로 위에 그 상호와 `내 사업장`이 붙는다. 집 안 누구도 안 넣었으면 큰 글자가 없다. 그 아래 `내 값`과 거리 줄(`낙찰과 차이
   0.123%p` 또는 `하한보다 N%p 아래`, ui-words), 낙찰 업체 실명·낙찰 값·참여 업체 수가 온다. 집 안 나머지 사업장이 넣었으면 판 아래에
   사업장마다 두 줄(상호, 그 아래 결과 말과 내 값)이 붙는다. 집이 땄는데 지금 연 사업장이 졌다고만 읽히지 않게 하려는 것이다(명세 §3.2
   주인 규칙 1~4). 모두 장부의 그 공고·그 사업장 줄이라 사이트 학교 화면과 숫자가
   같다. 순위는 두지 않는다. 장부에 순위가 없고, 확장이 명단에서 따로 세면 사이트와 갈라진다.
3. 마감 뒤 개찰 전이면 `개찰 전이에요`, 취소된 공고면 `공고취소`가 보인다. 개찰됐어도 우리 수집은 eaT 개찰 뒤 96~135분 늦고(2026-10
   실측) 장부 집계가 그 뒤에 더해진다. 그 사이에는 `eatbid에 개찰 결과가 아직 없어요` 한 줄이 보인다. 이때는 eaT에 결과가 떠 있으므로
   주어를 우리로 둔다. 사장님은 개찰 당일 결과를 본다(몇 시쯤인지는 명세 §7 확인 2로 묻는다). 개찰 뒤 장부 반영이
   3시간 안에 들어오지 않으면 이 판을 달기 전에 반영을 앞당기는 일을 먼저 한다(명세 §2). 다시 볼 시각은 적지
   않는다(원천이 없음, state-words §3).

eatbid 값 줄은 이번 버전에 두지 않는다. 장부의 `eatbid`는 미리 계산한 학습 값이라 계산식·집 안 조율 값을 받은 사업장에서 패널에 뜬 값과
다르다. 낙찰 값 옆에 놓이면 "값대로 넣었으면 땄겠다"는 가정 답을 배치가 대신 만든다(state-words §3: `…으로 했다면` 금지). 화면에 뜬 값의
원천인 값 표시 장부(ADR 0068)는 계산식·집 안 조율 값을 사업장·화면으로 가르지 못한다. 그 열이 생기면 다시 본다. 끝난 공고 상세에서도
eaT가 사업자번호(`ds_brNo`)를 준다는 것은 2026-12-06 실측에 있다(명세 §2). 단계 표지는 판과 떼어 먼저 낸다(구현 3a).

### 3.4 넣은 값 줄

eaT 상세가 그 업체가 이미 넣은 금액을 데이터(`ds_eftInfo.EFT_ALL_AMT`)로 주는지는 **실측이 없다**(확장 표본의 `submitted`는 합성이다).
#272가 그 값을 읽어 Server에 남기도록 되어 있으므로, 관측 표에 넣은 금액이 실제로 쌓였는지를 우리가 먼저 읽기 전용으로 확인한다.
있으면 다음 버전은 같은 값을 패널에도 보인다. 기초금액 대비 %로 보이고 원 금액은 보조로 둔다(ADR 0074). 이미 넣은 공고의 eaT 화면이 어떻게 보이는지(금액 칸이
그 값으로 차 있는지, 잠기는지)는 실측하지 못했다. 넣은 공고에서 `금액 칸에 넣기`·`복사`를 둘지가 거기에 달려 있어 §7에 남긴다. 두 확인 전까지 패널은 지금 그대로다.

## 4. 기각한 대안

[PDR-0023](../decisions/0023-extension-panel-per-eat-screen.md) "대안과 기각 이유"가 정본이다. 요약하면 다음과 같다.

- 목록 행 배지는 eaT 단추를 가린다. 목록에서는 사업장도 맞출 수 없다(사업자번호 없음, 이름 문자열은 정체성 금지).
- 목록 전체 값은 사업장을 맞출 수 없다. 표시 장부가 부풀고, 사이트 `넣을 공고`와 겹친다.
- 고른 행 미리 보기는 사업장을 맞출 수 없다. 두 번 누르면 상세가 열려 얻는 것이 작다.
- 패널 안 기관 추이 차트는 값과 넣기 단추를 첫 화면 밖으로 민다. 사이트(#563)와 계산이 갈라진다.
- 같은 품목만 거르면 회차의 3분의 1이 빠지고(품목이 없는 회차 33%, PDR-0007) 무엇이 빠졌는지 패널에 보이지 않는다.
- 이용권 없는 계정에 맛보기로 열면 "값과 분석은 계약 업체에만"과 어긋난다.

## 5. 다른 기획 세션과의 경계

| issue | 닿는 곳 | 이 기획의 입장 |
|---|---|---|
| #554 업체 조회 | 낙찰 업체 이름 링크의 대상 | 주소는 #554가 정한다. 정해지기 전에는 링크 없이 글자 |
| #563 차트 묶음 | 지난 낙찰 집합·조건, 기관 추이 차트 | 패널은 기관 화면 집합의 앞 3줄만. 차트는 #563 |
| #564 근거 표시 | 판의 표본 수·기간 | 패널은 건수를 두지 않는다(지표가 아니라 최근 세 줄). 장부의 `asOf`·계산 버전은 들고 있고 어디에 보일지는 #564 규칙을 따른다 |
| #557 사업장 여럿 | 한 계정의 여러 사업장 값 | 패널은 eaT에 로그인한 업체 하나만 본다. 사업장 바꾸기는 #557이 정하면 그때 |
| #560 온보딩 | 확장 설치 뒤 첫 화면 | 이 기획은 설치 뒤 패널 상태만. 설치 흐름은 #560 |
| #561 월간 리포트 | 개찰 결과와 성적 | 개찰 결과 판의 숫자와 리포트의 숫자가 같은 원천(공고 장부 `getOrganizationAuctionLedger`, 결과 판정 `ownStateOf`)을 쓴다 |

## 6. 구현 순서

[`spec.md`](spec.md) §6. 새 기능 멈춤(2026-12-10)이 풀린 뒤 구현 issue로 쪼갠다.

## 7. 사장님 확인

[`spec.md`](spec.md) §7과 issue #565 끝 댓글에 같은 목록을 둔다.

## 부록 — 지난 낙찰 밀도 재현 SQL

2026-12-10 운영 DB 읽기 전용(`SET default_transaction_read_only=on`) 조회다. 개정본마다 기관 연결이 있어 `DISTINCT auction_attempt_id`로
공고 단위로 셌다. 마감 시각은 어느 개정본이든 창 안이면 넣었으므로 근사다.

```sql
WITH open_att AS (
  SELECT DISTINCT r.auction_attempt_id, ao.organization_id
  FROM core.auction_revision r
  JOIN core.auction_organization ao ON ao.auction_revision_id = r.auction_revision_id
  WHERE r.deadline_at BETWEEN now() - interval '30 days' AND now()
), org_awards AS (
  SELECT ao.organization_id, count(DISTINCT a.auction_attempt_id) AS n
  FROM core.award_decision a
  JOIN core.auction_organization ao ON ao.auction_revision_id = a.auction_revision_id
  WHERE a.awarded_at BETWEEN now() - interval '395 days' AND now() - interval '30 days'
  GROUP BY ao.organization_id
)
SELECT count(*) AS attempts,
       count(*) FILTER (WHERE coalesce(oa.n, 0) >= 1) AS with_prior,
       count(*) FILTER (WHERE coalesce(oa.n, 0) >= 3) AS with_prior3,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY coalesce(oa.n, 0)) AS median_prior
FROM open_att o LEFT JOIN org_awards oa USING (organization_id);
-- 2026-12-10 결과: attempts 16547, with_prior 16474, with_prior3 16355, median_prior 27
```

기관 역할은 모두 `purchaser` 하나였다(3,640,320행). 같은 하한율로 좁히면(그 공고의 가장 최근 관측 개정본 하한율, 지난 낙찰도 개정본의
하한율로 묶음) 다음과 같다.

```sql
WITH open_att AS (
  SELECT DISTINCT ON (r.auction_attempt_id) r.auction_attempt_id, ao.organization_id, r.floor_rate
  FROM core.auction_revision r
  JOIN core.auction_organization ao ON ao.auction_revision_id=r.auction_revision_id
  WHERE r.deadline_at BETWEEN now() - interval '30 days' AND now() AND r.floor_rate IS NOT NULL
  ORDER BY r.auction_attempt_id, r.observation_id DESC
), org_awards AS (
  SELECT ao.organization_id, r.floor_rate, count(DISTINCT a.auction_attempt_id) n
  FROM core.award_decision a
  JOIN core.auction_revision r ON r.auction_revision_id=a.auction_revision_id
  JOIN core.auction_organization ao ON ao.auction_revision_id=a.auction_revision_id
  WHERE a.awarded_at BETWEEN now() - interval '395 days' AND now() - interval '30 days'
  GROUP BY 1,2
)
SELECT o.floor_rate, count(*) attempts,
  count(*) FILTER (WHERE coalesce(oa.n,0)>=1) with_prior,
  count(*) FILTER (WHERE coalesce(oa.n,0)>=3) with_prior3,
  percentile_cont(0.5) WITHIN GROUP (ORDER BY coalesce(oa.n,0)) median_prior
FROM open_att o LEFT JOIN org_awards oa ON oa.organization_id=o.organization_id AND oa.floor_rate=o.floor_rate
GROUP BY ROLLUP(o.floor_rate) ORDER BY attempts DESC LIMIT 6;
```

| 하한율 | 공고 | 지난 낙찰 1건 이상 | 3건 이상 | 중앙값 |
|---|---|---|---|---|
| 전체 | 16,547 | 16,284 (98.4%) | 15,729 | 16 |
| 90% | 10,504 | 10,442 (99.4%) | 10,326 | 20 |
| 88% | 5,846 | 5,687 (97.3%) | 5,301 | 9 |
| 84.245% | 163 | 125 | 81 | 2 |
