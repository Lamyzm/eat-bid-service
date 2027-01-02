---
id: PRODUCT-EXTENSION-NEXT-SPEC
status: draft
canonical_for: extension-next-version-spec
last_reviewed: 2027-01-01
review_trigger: extension-panel-state-or-ledger-contract-change
---

# 확장 다음 버전 명세 — 화면·계약·구현 순서 (#565)

> 2026-12-25: 화면은 #1390의 확정 시안대로 구현했고 계약은 `getMyPanelNotice`(#1389) 하나로 바뀌었다. 무엇이 달라졌는지는 PDR-0023의
> "2026-12-25에 고친 것"이 정본이고, 이 문서에서 그와 다른 자리(§3의 배치와 문구, §4의 `include` 확장)는 구현하지 않은 초안이다.
>
> 2027-01-01: 기초금액 대비 %는 사이트와 확장이 모두 소수 셋째 자리에서 버린다(#1603). 이 문서가 말하는 `shownRate`의 반올림과
> `gapToWinning`은 없앴다. 표기 규칙은 [`screen-system.md`](../screen-system.md)의 숫자 표기가 정본이다.

결정: [PDR-0023](../decisions/0023-extension-panel-per-eat-screen.md)(Proposed). 까닭과 흐름: [`plan.md`](plan.md). 이 문서는 구현 issue가
그대로 가져갈 화면 상태, 계약 초안, 시험, 순서를 적는다. 구현은 새 기능 멈춤(2026-12-10)이 풀린 뒤다.

시안: https://claude.ai/artifact/FxgjJFsRTJVYvBdY788YVb

## 1. 바뀌지 않는 것

- eaT에 쓰는 곳은 `eat-adapter/fill-amount.ts` 하나다. ADR 0077 다섯 조건과 금지 검사(`scripts/forbidden-scan.mjs`)는 그대로다.
- eaT에 보내는 요청은 0건이다. 페이지 쪽 스크립트가 읽는 자리(`read-nexacro.ts`)는 늘지 않는다.
- manifest 권한(`sidePanel`, `contextMenus`, 사이트 origin host 권한 하나)은 그대로다. 새 탭 열기(`chrome.tabs.create`)는 권한이 필요 없다.
- eaT에서 읽어 Server로 보내는 값은 늘지 않는다. eaT 관측 POST(#272)가 싣는 셋 그대로다. 그래서 `/privacy`는 고치지 않는다. 다만 확장이
  Server에서 받아 보이는 것(학교 장부)이 늘므로 `apps/extension/STORE.md`의 기능 설명·권한 사유는 구현 2에서 함께 고친다.
- 값 표시 장부(`bid_display_record`, ADR 0068)는 값 판에만 남는다. 새 판(지난 낙찰·개찰 결과·내 값 줄)은 장부에 쓰지 않는다.

## 2. 패널 상태

`apps/extension/src/judge/panel-view.ts`의 `PanelBody`에 넣는 순서다. 앞 단계가 막히면 뒤 요청은 나가지 않는다는 규칙은 그대로다.
값 응답에 `auction`이 있는 상태(아래 표에서 "머리"라 적은 것)는 맨 위에 학교 이름·공고명·공고번호, 그 아래 업체 이름을 둔다(§3.0). `auction`이 없는
상태(`auction-not-found`, 목록 화면)는 머리 줄 없이 업체 이름만 둔다.

**열린 공고에서 `amountAccess`가 없으면**(기초금액이 없어 서버가 이용권을 묻지 않음, `get-business-bid-value.ts`·`decide-business-value.ts`) `no-value`의
`not-computed`다. `no-value`는 장부를 부르지 않으므로 이용권을 몰라도 새는 것이 없다. 끝난 공고(`closed`) 갈래는 서버가 이용권을 언제나 묻으므로, `amountAccess`가 없는 것은 확장이 `amount-access`를 보내지 않았을 때뿐이다(옛 확장이 새 서버를 부름. 그 확장은 `closed`를 모른다). 새 확장에서 이 칸이 없으면 계약 위반으로 보고 분석 판을 열지 않고 "단계 모름"과 같은 꼴로 그린다.

**`closed`의 뜻.** 열린 공고 조회(`open-auction-queries.ts`의 `openScopePredicate`)에 걸리지 않는 공고다. 사이트 오늘 화면이 열린 공고를 고르는
같은 조건이라, 확장과 사이트가 "끝났다"를 다르게 말하지 않는다. `stage=cancelled`도 같은 파일의 공고취소 정의(진행상태 라벨 `공고취소`,
`CANCELLED_STATUS_LABEL`)를 그대로 쓴다.

**끝난 공고는 이 순서로 한 상태만 고른다.** ① 이용권(`withheld`면 이용권 없음·판정 실패에서 멈춤) → ② `stage`(`before-opening`·
`cancelled`·`unknown`이면 그 표지에서 멈춤, 장부를 부르지 않음) → ③ `stage=opened`이면 장부를 부를 수 있는지(`organizationId`가 없거나, 사업장 목록의
`supplier.kind`로 본 계정 사업장이 모두 원본 업체와 이어지지 않았으면 "장부 못 부름". 장부를 부르기 전에 아는 값이라 장부의 `linked`가 아니라
사업장 목록(`business.resource.ts`)을 쓴다. 지금 `server-facts.ts`의 `matchBusiness`는 이 칸을 버리므로 구현 3a가 싣는다) → ④ 장부 응답(오류면 "장부 오류", `signed-out`이면 지금의 로그인 상태) → ⑤ 장부에 이 공고
줄이 있는지(없으면 `closed-waiting`. 다만 마감 뒤 3일이 지나도 줄이 없으면 "단계 모름" 꼴로 바꾼다. `closesAt`이 null이면 상한을 재지 않고 `closed-waiting`에 둔다) → ⑥ 맞춘 사업장의 줄이 있는지(있으면
`closed`, 장부의 `businesses[].linked`로 맞춘 사업장이 이어지지 않았으면 `closed-facts`).
앞 단계에서 멈춘 상태는 뒤 조건을 보지 않으므로 한 응답이 두 상태에 들지 않는다. ③의 `supplier.kind`와 ⑥의 `linked`가 어긋나면(사업장
목록을 받은 뒤 연결이 바뀜) ⑥의 장부 값을 따른다. 장부가 그 응답 시점의 사실이기 때문이다.

**`closed-waiting`에 상한을 두는 까닭.** `stage`는 core 공고 기록의 진행상태에서, 장부는 mart 회차 요약에서 온다. 장부는 격리 회차,
개찰 시각이 없는 회차, 기초금액이 없는 공고를 뺀다(`drizzle-auction-ledger-reader.ts`, `round-summary.ts`). 이런 공고는 `stage=opened`여도
장부 줄이 영영 생기지 않아 "아직"이 거짓이 된다. 기초금액 없음·개찰 시각 없음은 구현 1의 `stage` 대응표에서 `unknown`으로 내고(장부 원천과
같은 조건), 그래도 남는 원천 불일치는 마감 뒤 3일 상한이 막는다. 수집 지연(96~135분)과 장부 반영을 넉넉히 넘는 값이고, 구현 1의 반영
시간 실측으로 다시 정한다.

| 상태 | 언제 | 패널(위에서 아래) | 새 요청 |
|---|---|---|---|
| `value`(바뀜) | 열린 공고, 값 있음 | 머리 → eatbid 값 → 넣기·복사 → **이 학교 지난 낙찰**(접힘) | 장부 1회(§4.2 캐시) |
| `no-value`(바뀜) | 열린 공고, 이용권 `granted` 또는 `amountAccess` 없음(기초금액 없음), 값 없음 | 머리 → 까닭 표지(`not-computed`는 `아직 계산 전이에요`, `not-offered`는 state-words `value.not-offered`의 첫 줄 `이 공고는 값을 드리지 않아요`만) → `이 학교 전체 낙찰` 링크 한 줄(`organizationId`가 없으면 링크도 없음). 지난 낙찰 판은 두지 않는다 | 없음 |
| 이용권 없음 | 이용권 `withheld`(까닭이 `unavailable`이 아닌 것) | 머리 → 지금 그대로(`이용권 없음`, `render.ts`). 분석 판 없음 | 없음 |
| 판정 실패 (바뀜) | 이용권 `withheld`이고 까닭 `unavailable` | 머리 → state-words `block.read-failed` 꼴 `값을 불러오지 못했어요`(끝난 공고면 `개찰 결과를 불러오지 못했어요`) + `다시 시도`. 참조 번호는 서버 응답이 실어 줄 때만 state-words `check.failed`처럼 붙이고, 지금 값 조회 응답에는 그 칸이 없어 두지 않는다. 분석 판 없음. **지금은 서버가 이 경우를 `not-computed`로 내 패널이 `아직 계산 전이에요`를 보인다**(`decide-business-value.ts`). `amount-access`로 갈라 거짓을 고친다 | 다시 시도 때 값 1회 |
| `closed-before-opening` **새** | ② `stage=before-opening`(마감 뒤 개찰 전) | 머리 → `개찰 전이에요` | 없음 |
| `closed-cancelled` **새** | ② `stage=cancelled` | 머리 → `공고취소`(eaT 진행상태 말 그대로) | 없음 |
| 단계 모름 **새** | ② `stage=unknown`(서버가 단계를 모름, 격리된 공고 포함) | 머리 → "장부 못 부름"과 같은 꼴(판 제목 `개찰 결과`와 `사이트에서 보기`만). "아직"이라 말하지 않는다. 사장님에게는 같은 일이라 꼴을 하나로 둔다 | 없음 |
| 장부 못 부름 **새** | ③ 공고의 `organizationId`가 없음, 또는 계정 사업장이 모두 `linked=false` | 머리 → 판 제목 `개찰 결과`와 오른쪽 `사이트에서 보기`(공고 상세) 링크만 있는 판. 결과 줄은 두지 않는다(무엇을 보러 가는 링크인지 제목이 말한다) | 없음 |
| 장부 오류 **새** | ④ 장부 요청이 `unavailable`(서버 오류·시간 초과)·`forbidden`·404 | 끝난 공고: 머리 → state-words `block.read-failed` 꼴 `개찰 결과를 불러오지 못했어요` + `다시 시도`. 열린 공고: 지난 낙찰 판만 빼고 값·넣기는 그대로 | 다시 시도 때 1회 |
| `closed-waiting` **새** | ⑤ `stage=opened`, 장부에 이 공고 줄이 아직 없음(맞춘 사업장 `linked` 여부와 상관없이) | 머리 → `eatbid에 개찰 결과가 아직 없어요` | 장부 1회(캐시 안 씀) |
| `closed` **새** | ⑥ 맞춘 사업장의 이 공고 줄이 있음 | 머리 → **개찰 결과**(§3.2) | 장부 1회(캐시 안 씀) |
| `closed-facts` **새** | ⑥ 맞춘 사업장이 `linked=false`이고 다른 이어진 사업장의 이 공고 줄은 있음 | 머리 → 개찰 결과 판의 공고 사실(결과 문장·내 값 없이 낙찰 업체·낙찰 값·참여, §3.2 순서 1과 같은 꼴) | 장부 1회 |
| `not-detail` | eaT 목록 화면, eaT 아닌 탭 | `eaT 공고 상세를 열어 주세요`(state-words `eat.open-detail`이 `공고 상세 아님`·`eaT 공고 아님` 둘을 대체한다. 지금 `render.ts` 글은 구현 3에서 맞춘다) | 없음 |

- **이용권 판정은 서버가 갈래마다 싣는다.** §4.1의 `amountAccess`(이미 있는 `bidBoardAmountAccessSchema`: `granted` 또는
  `withheld`+까닭)다. 확장은 분석 판(장부 요청)을 `granted`일 때만 연다. 값 없음 까닭(`not-computed`)으로 짐작하지 않는다. 기초금액이
  없으면 서버가 이용권을 묻기 전에 `not-computed`를 내기 때문이다(`decide-business-value.ts`). 까닭 `unavailable`은 이용권을 읽지 못한
  것이라 `이용권 없음`으로 그리지 않는다(`auction-amount-access.ts`: 모르는 것을 없다고 말하지 않는다). **이용권 판정은 `stage`보다
  먼저 본다.** 이용권이 없으면 끝난 공고의 단계 표지도 그리지 않고 `이용권 없음`이다. `이용권 없음`과 `이용권 만료`를 가르는 일은 #378(`include=reason`)이
  맡고, 이번 버전은 지금 확장의 `이용권 없음` 한 말을 그대로 쓴다. 장부 operation 자체는 이용권을 묻지 않으므로(`PrincipalGuard`)
  이 판정이 확장 쪽 분석 판의 문이다. 서버에서 막는 일은 별도 issue다(PDR-0023 결정 8). 이용권 원천은 ADR 0089다.
- 장부 줄은 사업장 수만큼 겹친다. 개찰 결과의 주 판정은 **패널이 맞춘 사업장(`businessId`)의 줄**이다. 지난 낙찰 판은 `auctionId`로
  묶어 공고 하나에 한 줄로 센다(낙찰 값·낙찰 업체는 사업장과 상관없이 같다).
- **`내 사업장` 표지**는 낙찰 업체가 이 계정의 사업장(맞춘 사업장 자신 포함)이면 낙찰 업체 상호 뒤에 붙는다. 그 공고 줄 중 하나라도
  `own.won`이면 된다. 지난 낙찰 판과 개찰 결과 판 모두 같은 규칙이다. 다만 개찰 결과에서 맞춘 사업장 자신이 땄으면 결과 문장이 `낙찰`이므로
  표지를 붙이지 않는다.
- 맞춘 사업장이 장부에서 `linked=false`(원본 업체와 이어지지 않음, `businesses[].linked`)이면 줄 없음을 "아직 없음"이나 "안 넣음"으로
  읽지 않는다. 낙찰 업체·낙찰 값·참여는 사업장과 상관없는 공고 사실이므로, 다른 이어진 사업장의 줄이 있으면 그것으로 그린다(열린 공고의
  지난 낙찰 판, 끝난 공고의 `closed-facts`). 장부가 빈 배열이면 분석 판을 그리지 않는다. 빈 판이나 "자료 없음" 표지를 두지 않는다.
  **한계:** 장부는 원본 업체와 이어진 사업장의 줄만 내므로(`auction-ledger.response.ts`의 `businesses`), 등록만 하고 아직 이어지지 않은 새
  고객은 학교에 낙찰이 있어도 지난 낙찰 판이 없다. 공고 사실(낙찰 업체·낙찰 값)을 사업장 없이 내는 장부 opt-in은 별도 issue다(PDR-0023 영향).
- 공고의 `organizationId`가 없으면(서버 공고 기록의 기관이 null, `open-auction-reader.ts`) 장부를 부르지 않는다. 열린 공고는 지난 낙찰 판이
  없고, 끝난 공고는 위 표의 "장부 못 부름"이다.
- 같은 하한율의 지난 낙찰이 0건이면 지난 낙찰 판을 그리지 않는다. `이 학교 첫 공고예요`는 쓰지 않는다. 이 공고의 `floorRate`를
  모르면(null) 판을 그리지 않는다.
- 끝난 공고를 찾는 창은 **마감 12달**이다(§4.1). 우리가 수집하지 못한 끝난 공고는 서버가 `auction-not-found`를 내고 확장은 지금처럼
  `아직 계산 전이에요`를 보인다. eaT의 `BID_ABLE_YN=N`은 참여 자격이 없는 열린 공고에서도 나오므로(`eft-info-samples.fixture.ts`의
  `notEligible`) 끝난 공고 표지로 쓰지 않는다. 이 거짓을 고치는 일은 별도 issue다(PDR-0023 영향).
- **끝난 공고의 단계(`stage`)는 서버가 싣는다(§4.1).** 마감 뒤 개찰 전에는 eaT에도 결과가 없고, 취소된 공고는 장부에 영영 줄이 생기지
  않는다. 이 둘을 `closed-waiting`과 가르지 않으면 "아직"이 거짓이 된다. 서버가 단계를 모르면(`unknown`, 격리된 공고 포함) "아직"이라
  말하지 않고 `사이트에서 보기` 링크만 둔다(위 표 "단계 모름").
- **`closed-waiting`이 얼마나 이어지는지가 개찰 결과 판의 값을 정한다.** 수집 지연(eaT 개찰 뒤 96~135분, 2026-10 실측)에 장부 원천
  (`mart.org_round_summary`의 활성 build)이 새로 만들어지는 주기가 더해진다. 구현 1에서 개찰 뒤 장부 반영까지를 재고, **개찰 당일
  3시간 안에 반영되지 않으면 구현 3b(개찰 결과 판)를 미루고 장부 반영을 앞당기는 일을 먼저 issue로 연다.** 사장님이 결과를 보러 여는
  시각을 §7 확인 2로 묻고, 답이 오면 기준을 "그 시각에 판이 차 있음"으로 바꾼다. 끝난 공고 단계 표지(3a)는 이 기준과 상관없이 먼저
  낸다. 끝난 공고에 `아직 계산 전이에요`가 뜨는 지금 잘못을 판보다 먼저 고친다. 결과를 보러 여는 때에 늘 비어 있는 판은 다시 열리지
  않는다. 화면에는 시각을 적지 않는다.
- 끝난 공고 상세(`EPTM300M02`)는 2026-12-06 로그인 실측에서 `ds_eftInfo`(`BID_ABLE_YN=N`)와 `ds_brNo`(BRNO)를 주었다
  (`F:/eatbid-local/eat-capture/snapshots/screens-logged-in.md`, `detail-response-shape.json`, `eft-info-samples.fixture.ts`의 `closed`
  표본 = 개찰 공고 E261125-706411-0). 구현 3의 첫 시험이 이 표본으로 사업장 맞추기를 확인한다.

## 3. 화면 명세

글자 단과 토큰은 지금 패널(`src/panel/panel.css`, #240 토큰)을 그대로 쓴다. 글자 단은 14·17·24·32px 넷이고 단추는 48px다. 초록은 쓰지
않는다. 숫자는 모두 `tabular-nums`, 넣기 단추는 지금처럼 상호만 줄이고 `금액 칸에 넣기`는 줄이지 않는다(`.bn`·`.bl`).
패널 몸은 세로로 스크롤된다. 펼친 판이 패널 높이를 넘어도 잘리지 않는다. 첫 화면 판정(머리·값·넣기·접힌 지난 낙찰)은 접힌 상태로,
패널 높이 약 630px(1366×768 화면에서 크롬 탭·주소줄과 작업표시줄을 뺀 높이)에서 한다.
`다시 시도` 단추는 보조 꼴(`second`)이다. 다시 불러와 값이 오면 같은 자리에 파란 넣기 단추가 나타나므로, 같은 꼴이면 한 번 더 누른 손이
값을 보기 전에 eaT 칸을 채운다.
`사이트에서 보기`·`이 학교 전체 낙찰`과 줄 링크는 **사이트 창 하나**에 연다. 패널은 그 창의 활성 탭을 따라 다시 읽으므로
(`browser-ports.ts`·`controller.ts`) eaT 창 안에서 사이트 탭을 앞으로 띄우면 패널이 `eaT 공고 상세를 열어 주세요`로 바뀌고, 뒤 탭으로 열면
눌러도 아무 일이 없어 보인다. 그래서 eaT 창과 따로 사이트 창을 띄운다(`chrome.windows.create`, 권한 필요 없음). 사이트 창은 화면 오른쪽 절반 크기로 띄워 eaT 창을
통째로 덮지 않는다(1366px 노트북에서 eaT가 닫힌 것으로 읽혀 다시 로그인하는 일을 막는다). 확장이 연 사이트 창이 남아
있으면 그 창의 탭 주소를 바꾸고(`chrome.tabs.update`) 그 창을 앞으로 올린다. 링크를 누를 때마다 창·탭이 쌓이지 않게 한다. 창·탭 id는
background가 아니라 패널 페이지가 든다(MV3 background는 쉬면 메모리를 잃고, manifest에 `storage` 권한이 없다). 패널이 다시 열려 id를
잃었으면 이미 있는 사이트 host 권한으로 `chrome.tabs.query({ url: 사이트 origin/* })`를 불러 찾는다. 새 권한은 없다. 지난 낙찰 판의 펼침은
패널 페이지가 공고번호마다 기억하므로 eaT 창으로 돌아와 같은 공고를 보면 그대로다. 화살표는 `aria-hidden` 그림이다. 링크를 누른 뒤에도
eaT 창이 닫히거나 최소화되지 않고 패널과 함께 그대로 남고, 같은 공고로 돌아오면 지난 낙찰 판의 펼침도 그대로인지를 e2e로 본다.

### 3.0 머리 줄

```
가나다라초등학교병설유치원                  24px 800 ink, 줄이지 않고 줄바꿈
2027년 1월 육류(한우) 구매                  14px ink-2, 두 줄까지 줄바꿈하고 넘으면 말줄임
E261204-706627-0                           14px ink-2, tabular
┌ 가나푸드                                 ┐  값 판 첫 줄, 17px 700 ink(두 줄까지). 업체 이름은 머리가 아니라 값 판 안에 둔다
│ eatbid 값 · 기초금액 대비                │
│ 89.217%   3,532,994원                    │
└──────────────────────────────────────────┘
```

- 원천: 값 응답의 `auction.organizationLabel`·`auction.title`(공고명, §4.1 `include=auction-context`)·`auction.displayBidNo`. 응답
  전(`checking`)에는 세 줄을 두지 않는다. 공고를 옮기면 앞 공고의 줄을 지우고 새 응답을 기다린다. 지금도 `checking`은 값·넣기 판 전체를
  `불러오는 중이에요` 판으로 바꾸므로(`render.ts`) 앞 공고의 넣기 단추는 남지 않는다. `organizationLabel`·`title`이 null이면 그 줄을 뺀다. `displayBidNo`가 null이면 지금처럼 eaT에서 읽은 공고번호로 대신한다
  (`panel-view.ts`).
- 공고명을 두는 까닭: 같은 학교가 같은 주에 육류·가공품·수산 공고를 따로 낸다. 학교 이름만으로는 앞 공고의 패널이 남았는지 가를 수
  없다(2026-12-10 실사용 리뷰).
- state-words `value.not-yet`의 둘째 줄(학교 이름)은 머리 줄과 겹치므로 확장에서는 두지 않는다.
- 학교 이름이 가장 큰 까닭: 공고를 넘길 때마다 바뀌는 줄이 맨 위에 있어야 앞 공고의 패널이 남았는지 한눈에 보인다. 학교 이름을 먼저
  보고 싶다는 사장님 말(2026-10-14 통화)과 세 차례 실사용 리뷰(2026-12-10)를 따른다. 학교 이름은 줄이지 않는다(같은 학교의 초등학교·
  병설유치원 공고를 가른다, PDR-0023 결정 2).
- **업체 이름은 값 판의 첫 줄이다.** 같은 공고를 집 안 다른 사업장으로 다시 로그인해 열면 학교·공고명·공고번호는 그대로이고 바뀌는 것은
  업체와 값뿐이다. 업체 이름이 머리 아래 회색 줄이면 값이 바뀐 것을 놓치고 앞 사업장 값을 손으로 옮겨 칠 수 있다(2026-12-10 실사용
  리뷰, 막음). 그래서 업체 이름을 값과 한 판에 묶어 ink로 둔다. 값이 없는 상태(`no-value`·이용권 없음 등)도 까닭 표지 판의 첫 줄에 둔다.
  지금 패널의 `.firm-name`(24px 머리)은 구현 2에서 이 꼴로 바꾼다.

### 3.1 이 학교 지난 낙찰 판

접힘(기본):

```
┌ 이 학교 지난 낙찰                                 ▾ ┐   누름 줄 전체 최소 44px, 17px 700 ink
└──────────────────────────────────────────────────┘
```

펼침:

```
┌ 이 학교 지난 낙찰                                 ▴ ┐
│ 개찰일   낙찰 업체                 낙찰 값          │   열 머리, 14px ink-3, 화면에 보임(줄 링크 이름에 같은 말이 있어 `aria-hidden`)
│ 11-21   가나축산                   89.218%  ↗       │   줄 전체가 링크, 높이 44px, 날짜 14px ink-3, 상호 17px(말줄임), 낙찰 값 17px 400 ink-2(펼친 줄 셋이 위 값 판의 32px 값과 다투지 않게 굵기를 뺀다)
│ 10-30   다라식품  내 사업장        89.904%  ↗       │   `내 사업장` 14px 700 ink-2 표지, 줄이지 않음
│ 10-02   가나축산                   88.977%  ↗       │
│                                 이 학교 전체 낙찰 ↗ │   14px, 누름 높이 44px
└──────────────────────────────────────────────────┘
```

- 접고 펼치기는 `<details>`/`<summary>`(또는 `aria-expanded` 단추)다. **공고를 옮기면 다시 접힌다.** 접어 두는 까닭(아래)이 첫 펼침
  한 번으로 하루 내내 꺼지지 않게 하려는 것이다. 같은 공고 안에서는 펼친 채로 둔다.
- **기본으로 접는 까닭.** 하한선 위치는 규칙의 추첨과 구별되지 않았다(PDR-0009). 최근 세 줄이 우연히 한쪽으로 몰리면 사장님이 값을
  옮길 수 있다.
- **줄 집합과 이름.** 줄은 이 공고와 `floorRate`가 decimal로 같은 지난 공고다. 88%와 90%의 낙찰은 2%p쯤 떨어져 있어 섞으면 값과 동떨어져
  보인다. 그러나 같은 하한율 안에도 eaT 낙찰방식 코드(최저가 003·적격심사 7종, EAT-200)가 갈리고, 장부와 값 응답에는 낙찰방식 칸이 없다.
  그래서 판은 거르는 조건을 이름으로 내세우지 않는다(`같은 낙찰방식`이라 부르면 거짓이 되고, ui-words는 `하한율`을 공고 정보 줄에만
  쓴다). 그리고 **건수를 두지 않는다.** 조건을 말하지 않은 건수(`지난 1년 낙찰 20건`)는 바로 아래 `이 학교 전체 낙찰`(거르지 않은 사이트
  학교 화면)과 숫자가 달라 거짓처럼 읽힌다(2026-12-10 세 차례 리뷰). 이 판은 지표가 아니라 그 학교 최근 결과 세 줄이라 표본 수를 내세울
  자리가 아니고, 줄이 0건이면 판 자체를 그리지 않으므로 접힌 줄은 제목 하나로 충분하다. 낙찰방식 코드를 장부에 opt-in으로 더해 함께
  거르는 일은 #563과 같이 정한다(§4.2).
- 줄 고르기: `getOrganizationAuctionLedger?include=winner`의 `rows`를 `auctionId`로 묶고, 위 거르기와 `outcome.state = awarded`이며
  `outcome.winning`이 있는 줄만 남겨 개찰일 최근순으로 셋을 자른다. 장부의 근거 칸(`asOf`·계산 버전)은 패널 자료에 함께 들고, 어디에
  보일지는 #564가 정한다.
- 숫자 범위(최저~최고)·평균은 두지 않는다. 이 판은 비교 집단(PDR-0007)이 아니라 그 학교 최근 결과 몇 줄이다.
- `지난 1년`은 장부 창이다(개찰 KST 달 12개, 이번 달 포함).
- 패널 폭이 좁아(400px 아래) 한 줄에 날짜·상호·`내 사업장`·낙찰 값이 다 들어가지 않으면 줄을 두 줄로 쓴다. 첫 줄은 상호와 `내 사업장`,
  둘째 줄은 날짜와 낙찰 값이다. `내 사업장` 표지 때문에 상호가 `다…`로 잘리면 집 안 어느 사업장이 땄는지 모른다. 두 줄 꼴에서는 열 머리를 두지
  않는다(칸이 줄 꼴과 맞지 않는다. 줄 링크의 접근성 이름은 그대로다).
- 날짜는 `openedAt`(instant)을 KST 날짜로 옮긴 `MM-DD`. 이번 해가 아닌 줄은 `YY-MM-DD`(창이 이번 달 포함 12달이라 1~11월에만 생긴다).
- 값은 `outcome.winning.rate`(기초금액 대비 %)를 공용 `shownRate`로 소수 셋째 자리에 맞춘 글이다(지금 확장의 `formatPercent`는 반올림하지
  않아 넷째 자리가 보인다). 사정률을 섞지 않는다.
- 낙찰 업체 상호: `winner.name`. `winner.name`이 null이면 사이트 학교 화면과 같은 `업체 이름 없음`(`school-notices.tsx`)을 ink-2로 둔다.
  빈 칸으로 두면 줄이 깨진 것처럼 읽히고, 사이트와 다른 말을 짓지 않는다. 업체 상세(#554)가 생기고
  장부가 업체 id를 주면 상호가 그 링크가 된다(§4.3). 그 전에는 줄 링크가 공고 상세로 간다.
- 줄 링크: 사이트 공고 상세 `/auctions/{auctionId}`. 접근성 이름은 `개찰일 상호 낙찰 값 N%`를 잇는다.
- `이 학교 전체 낙찰`: 사이트 학교 화면, 주소는 공용 `buildSchoolRoute`(§4.4)가 만든다. 맞춘 사업장이 계정의 첫 사업장이면 `firm`을 빼는
  것은 호출하는 쪽이 정해 넘긴다(웹 호출처와 같은 규칙). 학교 화면은 하한율로 거르지 않아 건수가 다르므로
  `사이트에서 보기`라 부르지 않고 집합이 다르다는 것이 드러나는 이름을 쓴다. 학교 화면에 같은 거르기를 둘지는 #563이 정한다.

### 3.2 개찰 결과 판

```
┌ 개찰 결과                         사이트에서 보기 ↗ ┐
│ 가나푸드                                            │   로그인한(맞춘) 사업장 상호, 17px 700 ink. 표지 없음
│ (다라식품  내 사업장)                               │   주인이 다른 사업장일 때만 있는 주인 줄
│ 하한 위                                             │   32px 800(판의 주인). `결과 모름`만 24px
│ 내 값          89.341%                              │   줄 높이 44px, 17px 700
│ 낙찰과 차이    0.123%p                              │   17px, tabular. 하한미달이면 `하한보다 0.244%p 아래`(사이트와 같은 표기)
│ ───────────────────────────────────────────────── │
│ 낙찰 업체      가나축산                              │   17px. 집 안 사업장이 땄으면 이 줄 대신 아래 "집 안 사업장" 규칙
│ 낙찰 값        89.218%                              │   17px 700
│ 참여           14곳                                  │   17px ink-2
│ ───────────────────────────────────────────────── │
│ 다라식품  내 사업장                                  │   이 계정의 다른 사업장(넣은 것만). 첫 줄 상호 17px + `내 사업장` 표지
│ 하한미달            88.990%                         │   둘째 줄 결과 말 17px · 내 값 17px 700. 없으면 이 칸 없음
└──────────────────────────────────────────────────┘
```

- 결과 문장은 ui-words의 **결과 다섯 말**(`낙찰`·`하한 위`·`하한미달`·`유찰`·`결과 모름`)이다. 판정은 사이트 결과 화면의
  `ownStateOf`(`apps/web/src/entities/auction-ledger/utils/ledger-result.ts`)와 **같은 순서**다.

  | 순서 | 조건 | 문장 |
  |---|---|---|
  | 1 | `own`이 null(이 사업장이 넣지 않음) | 문장 없음, 내 값 칸 없음(ui-words `안 넣음`: 칸을 비운다) |
  | 2 | `outcome.state = failed` | `유찰` |
  | 3 | `outcome.state = undetermined` | `결과 모름` |
  | 4 | `own.won` | `낙찰` |
  | 5 | `own.belowFloor = true` | `하한미달` |
  | 6 | `own.belowFloor = false` | `하한 위` |
  | 7 | `own.belowFloor = null` | `결과 모름`(하한을 몰라 단정하지 않는다, AGENTS 3) |

  `own.won`을 `belowFloor`보다 먼저 본다. `belowFloor`는 그 사업장의 가장 낮은 줄로, `won`은 하한 위 줄로 정하므로 둘 다 참일 수 있다
  (`auction-ledger-row.ts`의 `wonBy`). 같은 판정을 두 번 쓰지 않도록 구현 1에서 `ownStateOf`를 web과 확장이 함께 쓰는 공용 순수 함수로
  옮긴다(갈 자리는 §4.4). `낙찰`도 같은 ink다. 초록·빨강을 쓰지 않는다. 문장 뒤에 까닭이나 위로를 붙이지
  않는다.
- `내 값`: `own.value.rate`(기초금액 대비 %) 하나다. 원 금액은 두지 않는다. 값의 주 표시는 기초금액 대비 %이고(ADR 0074), 원 금액과
  eaT 명단을 맞대는 일은 사이트 공고 상세가 맡는다(그 화면은 명단 금액 열이 없는 단계에서만 원 금액을 칸에 둔다, `present-values.ts`의
  `showsWon`). `own.value`가 null이면(예정가격 미관측) 값 칸을 비운다.
- **숫자 표기는 사이트와 같은 함수다.** 장부 값은 소수 넷째 자리라, 사이트는 `shownRate`로 셋째 자리에서 반올림하고 거리는
  `gapToWinning`(`apps/web/src/entities/auction-ledger/utils/ledger-result.ts`)·`belowNote`(공고 상세의 `_values/utils/present-values.ts`, 지금은 내보내지 않는 함수)로 쓴다. 확장의 `formatPercent`는 반올림하지 않으므로 그대로
  쓰면 숫자가 갈린다. 구현 1에서 `ownStateOf`와 함께 이 셋을 공용 순수 함수로 옮기고 확장은 그것만 쓴다. 부호는 사이트를 따른다(`+`를
  붙이지 않는다). 내 값이 낙찰 값보다 낮은 `하한 위`(적격심사·승계 공고)처럼 차이가 음수인 때의 글도 확장이 따로 정하지 않고 그 함수가
  내는 글을 그대로 쓴다.
- 거리 줄(ui-words 118·219행): `하한 위`면 `낙찰과 차이 N%p`(`own.value − outcome.winning.rate`), `하한미달`이면 `하한보다 N%p 아래`
  (`floor` − `own.value`, `floor`는 장부의 이 공고 하한). 둘 중 쓰는 값이 null이면 줄이 없다. `낙찰`·`유찰`·`결과 모름`에는 없다.
- **판의 첫 줄과 주인 줄.** 끝난 공고에는 값 판이 없으므로 개찰 결과 판의 첫 줄이 지금 eaT에 로그인한 사업장(맞춘 사업장) 상호다(17px 700
  ink, 열린 공고 값 판 첫 줄과 같은 자리·같은 꼴). 같은 공고를 두 사업장이 번갈아 열어도 판 맨 위에서 누구로 보고 있는지 읽힌다.
  결과의 주인이 맞춘 사업장이면 이 첫 줄이 곧 주인 줄이다. 주인이 다른 사업장이면 첫 줄 아래에 주인 상호 줄(17px 700, 뒤에 `내 사업장`)을
  하나 더 두고 결과 말을 그 아래에 둔다. 상호 없이 32px 결과 말만 있으면 위에서부터 읽어 "지금 연 사업장의 결과"로 받아들이기 때문이다
  (2026-12-10 실사용 리뷰). 맞춘 사업장 줄에는 `내 사업장`을 붙이지 않는다(로그인한 사업장이라 표지가 뜻을 더하지 않는다). 값 줄 라벨은
  그대로 `내 값`(ui-words)이고, 주인 줄 바로 아래에 둬 누구의 값인지 줄 순서로 묶는다. 주인은 이 순서로 고른다.
  1. 이 계정의 다른 `linked` 사업장이 땄으면 그 사업장이 주인이고 결과 말은 `낙찰`이다. 집이 땄는데 가장 큰 글자가 `하한 위`이면 "또
     졌다"로 읽고 닫는다(이 제품 이득의 대부분이 집 안 조율이다). 이때 낙찰 업체 줄은 따로 두지 않고 낙찰 값·참여 줄은 남긴다. 맞춘
     사업장이 넣었으면 그 결과는 낙찰 값·참여 아래 구분선 뒤에 "다른 사업장 줄" 꼴로 둔다.
  2. 아니면 맞춘 사업장이 넣었으면(`own`이 있으면) 맞춘 사업장이 주인이다.
  3. 맞춘 사업장이 안 넣었고 집 안 다른 사업장이 넣었으면 그 사업장이 주인이다. 집 안 두 곳이 번갈아 eaT에 로그인하므로 가장 흔한
     장면이다. 여럿이면 결과가 가장 앞선 곳(하한 위 → 하한미달 → 결과 모름) 하나가 주인이고 나머지는 다른 사업장 줄이다.
  4. 집 안 누구도 넣지 않았으면 맞춘 사업장 첫 줄 아래 결과 문장과 내 값이 없다(ui-words `안 넣음`: 칸을 비운다). 첫 줄 다음이 `낙찰 업체`
     줄이다.
- `closed-facts`(맞춘 사업장이 장부에 이어지지 않음)는 넣었는지 우리가 모르는 것이라 맞춘 사업장 첫 줄만 두고 결과 말·내 값을 두지 않는다.
  `결과 모름`은 ui-words에서 "하한이나 명단을 아직 관측하지 못한 공고"라 이 경우(공고 결과는 알고 이 사업장 연결만 모름)에 쓰면 뜻이
  어긋난다. 새 말을 짓지 않고 칸을 비운다. 맞춘 사업장의 낙찰 여부도 몰라 낙찰 업체 줄에 `내 사업장` 표지를 붙일 수 없다.
- 맞춘 사업장 자신이 땄으면(`낙찰`) 낙찰 업체·낙찰 값 줄은 결과 문장·내 값의 되풀이라 두지 않고 참여 줄만 둔다.
- 낙찰 업체·낙찰 값·참여: 장부의 이 공고. 상호가 null이면 낙찰 업체 값 칸에 `업체 이름 없음`(§3.1과 같은 말)을 둔다. `bidderCount`가 0이면(명단 미관측) 참여 줄을 뺀다.
  낙찰 업체·낙찰 값 줄은 **내 결과 문장이 아니라 공고 결과(`outcome.state`)로** 그린다. `awarded`이면 내 결과가 `결과 모름`(`belowFloor`
  null)이어도 그리고, `failed`·`undetermined`이면 그리지 않는다. 집 안 누구도 안 넣은 공고(주인 4)는 판이 낙찰 업체 줄부터 시작하고, 그 공고가
  유찰이거나 결과를 모르면 낙찰 업체 자리에 `유찰`·`결과 모름`을 17px 사실 줄로 둔다(내 결과 문장이 아니라 공고 결과다). `winner.name`이
  null인데 이 계정 사업장이 땄으면 주인 규칙 1이 주인 줄로 그 사업장 상호를 보이므로 낙찰 업체 줄은 따로 없다. 공고 결과 사실 줄은 라벨 없이 결과 말 하나다.
- **다른 사업장 줄.** 같은 공고에 이 계정의 다른 `linked` 사업장이 넣었으면(`own`이 있으면) 판 아래에 사업장마다 한 줄(`상호 · 결과 말 ·
  내 값`)을 두 줄로 둔다. 첫 줄은 상호와 `내 사업장` 표지, 둘째 줄은 결과 말과 내 값이다(좁은 패널에서 셋을 한 줄에 두면 상호가 잘린다).
  결과 말은 같은 표로 정한다. 낙찰 업체 줄에 `내 사업장`으로 이미 보인 사업장은 이 줄에서 뺀다(같은 사실을 두 번 두지 않는다).
  줄 묶음에 제목은 두지 않고 구분선으로 가른다. 집 안 두 사업장 값 조율이 이 제품 이득의 대부분이라, 하나만 보이면 "집이 땄는데 졌다"로
  읽힌다. 상호는 사이트 결과 화면이 사업장 칸에 쓰는 이름 규칙을 그대로 따른다(낙찰 업체 줄의 eaT 명단 이름과 다를 수 있다). 이 줄은 우리 계정 안
  사실이라 다른 고객의 자리 배정과 상관없다.
- **eatbid 값 줄은 두지 않는다.** 장부의 `eatbid`는 개찰 달 전에 미리 계산한 학습 값이라 계산식·집 안 조율 값을 받은 사업장에서는 패널에
  뜬 값과 다르다. 값 표시 장부(ADR 0068)는 학습 업체 값을 업체(`supplier_party_id`) 줄로, 계산식 값을 계정 줄 하나로 남기고 집 안 조율 값은
  남기지 않는다(`decide-business-value.ts`의 `businessValueLedgerEntries`). 학습 업체 사업장만 먼저 되살리면 사업장마다 판 모양이 달라지므로
  함께 미룬다(PDR-0023 결정 4).
- 순위는 두지 않는다. 장부에 순위가 없다.
- `사이트에서 보기`: 사이트 공고 상세 `/auctions/{auctionId}`.

### 3.3 내 값 줄과 넣기 단추(이미 넣은 열린 공고) — 구현 4, 앞 조건 둘 뒤

```
내 값                                       14px 700 ink-2
89.104%    3,528,519원                      32px 800 / 17px
eatbid 값  89.217%                          17px ink-2, 라벨+값 한 줄
eatbid 값과 다르게 넣음                      17px ink-2(지금 확장의 #271 꼴)
```

이 화면은 구현 4 앞 조건이 풀린 뒤 시안을 다시 그린다. 내 값과 eatbid 값을 같은 자리·같은 꼴에 두지 않아, 손으로 다시 칠 때 넣은 값을
eatbid 값으로 알고 옮기지 않게 한다. 아래의 이 학교 지난 낙찰 판은 열린 공고(A)와 같다.

(예시는 기초금액 3,960,000원. 실제 셈과 끝수 처리는 `judge/eat-amount.ts`를 따르고, 시험 고정값은 `eft-info-samples.fixture.ts`와 맞춘다.)

- **앞 조건 1(우리가 먼저 확인).** eaT 상세가 넣은 공고에서 `ds_eftInfo.EFT_ALL_AMT`를 주는지는 실측이 없다(`eft-info-samples.fixture.ts`의
  `submitted`는 합성 표본). #272 관측 표(`app.business_eat_observation`)에 넣은 금액이 null이 아닌 줄이 있는지 운영 DB를 읽기 전용으로
  먼저 본다. 없으면 이 절 전체를 미룬다.
- **앞 조건 2(사장님 확인 1).** 넣은 공고에서 eaT 금액 칸이 잠기는지·고쳐 낼 수 있는지.
- 넣은 금액이 있으면 **내 값이 이 화면의 주 숫자**이고 eatbid 값은 비교 줄로 내린다. 파란 넣기 단추를 두지 않는다. eaT에서 고쳐 낼 수
  없다고 확인되면 `복사`도 두지 않는다. 이 화면이 할 일은 확인이다.
- 비교 대상은 **지금 패널에 뜬 eatbid 값**이다(#271과 같다). 비교는 원 단위다(ui-words: 1원이라도 다르면 다르게 넣은 것). 글은 지금 확장의 #271 꼴
  `eatbid 값과 같게 넣음`·`eatbid 값과 다르게 넣음`을 그대로 쓴다.
- 두 조건 전까지 열린 공고 패널은 지금 그대로다(넣기 단추 규칙도 ADR 0077 조건 5 그대로).

### 3.4 목록·그 밖

목록 화면, eaT 아닌 탭, 로그인 안 됨, 등록 안 됨은 지금 그대로다(글만 state-words로 맞춘다).

## 4. 계약 초안

AGENTS 19에 따라 모두 `packages/contracts` operation이 소유한다. 응답 key 추가는 옛 확장·옛 server가 섞여도 깨지지 않게 opt-in
`include`로만 한다(`docs/architecture/time-and-value-contracts.md` 응답 호환 절).

### 4.1 `getMyBusinessBidValue`의 `include`를 넓힌다

지금: `include: z.literal("business-value").optional()`.

초안: 같은 key를 여러 번 받는 배열(선례 `bid-board.operations.ts`의 include preprocess)로 바꾸고 값을 넷으로 둔다.

| include 값 | 응답에 더하는 것 |
|---|---|
| `business-value` | 지금 그대로(`valued` state) |
| `auction-context` | 모든 갈래의 `auction.organizationId`(양의 정수 문자열)와 `auction.title`(공고명, `bidBoardRowSchema`에 이미 있는 칸), 둘 다 optional. 서버의 공고 기록이 이미 가진 값을 낸다 |
| `amount-access` | `auction`이 있는 모든 갈래의 `amountAccess`(`nullable().optional()`: 선례대로 null은 "묻지 않음"). 열린 공고는 지금처럼 기초금액이 없으면 묻지 않아 null이고, `closed` 갈래는 기초금액과 상관없이 늘 묻는다(이용권은 계정 단위라 공고와 무관하다, `auction-amount-access.ts`). 넣을 공고 판(`bid-board`)이 이미 쓰는 `bidBoardAmountAccessSchema`(`granted` 또는 `withheld`+`amountWithheldReasonSchema` 까닭, `unavailable` 포함)와 include 이름을 그대로 쓴다. 계정 이용권 판정(ADR 0089, `auction-amount-access.ts`)을 값 없음 까닭과 따로 낸다 |
| `closed` | 열린 공고에서 못 찾았을 때 **마감 KST 달 12개(이번 달 포함)** 창의 끝난 공고에서 공고번호 완전 일치 하나를 찾아 새 state `closed`로 낸다. 단계 `stage`(`before-opening`·`opened`·`cancelled`·`unknown`)를 아래 대응표로 싣는다 |

```ts
// business-bid-value.response.ts 초안 — 같은 family 안의 safeExtend만 쓴다(AGENTS 16)
// 공용 머리 자체를 넓혀 모든 갈래가 organizationId·title을 실을 수 있게 한다(include=auction-context일 때만 채움).
// title은 같은 family(bidBoardRowSchema)의 칸을 safeExtend로 optional하게 더한다.
export const businessBidValueAuctionSchema = bidBoardRowSchema.pick({ /* 지금 다섯 */ })
  .safeExtend({ organizationId: positiveBigintTextSchema.nullable().optional(), title: bidBoardRowSchema.shape.title.optional() })
  .meta({ id: "BusinessBidValueAuction" }); // 지금 component id를 그대로 둔다
// 이용권은 새 꼴을 만들지 않는다. bid-board.response.ts의 bidBoardAmountAccessSchema를 import해
// include=amount-access일 때만 각 갈래에 amountAccess로 optional하게 싣는다(같은 공개 값 atom의 재사용, AGENTS 16).
// state 갈래 하나 더(include=closed일 때만 나온다)
z.strictObject({
  state: z.literal("closed"),
  auction: businessBidValueAuctionSchema,
  amountAccess: bidBoardAmountAccessSchema.nullable().optional(), // 선례(bid-board.response.ts)와 같이 null=묻지 않음, 없음=요청 안 함
  stage: z.enum(["before-opening", "opened", "cancelled", "unknown"]), // 서버가 모르면 unknown. 추측해 채우지 않는다(AGENTS 3)
})
```

- `withheld`의 세부(없음·만료)는 지금 열린 공고 값 응답이 가르는 방식(state-words `value.pass-waiting`·`value.pass-ended`, 계획된
  `include=reason` #378)을 그대로 따른다. 이 초안은 이미 있는 까닭 어휘만 쓰고 새로 만들지 않는다. #378이 까닭을 더 가르면 같은
  `amountWithheldReasonSchema`에 더해 두 화면이 함께 받는다.
- **`stage` 대응표는 구현 1의 첫 산출물이다.** 공고취소는 진행상태 코드가 아니라 게시 종류(취소공고)로만 드러날 수 있으므로 두 열을 함께
  본다. 기초금액이 없거나 개찰 시각이 없는 공고는 장부 원천에 들어가지 않으므로 `unknown`으로 낸다(§2 `closed-waiting` 상한). 원천은 서버 공고 기록의 eaT 진행상태(code scheme `eat:bid-status`, 열
  `source_status_code_value_id`)다. 구현 1은 운영 DB에서 관측된 코드 값과 eaT 화면 말을 읽기 전용으로 모아(먼저 `docs/audit-source`의
  판단·census를 본다) "코드 값 → `before-opening`·`opened`·`cancelled`" 표를 계약 주석과 시험 고정값에 적고 PR에서 리뷰받는다. 표에 없는
  코드, 진행상태가 null인 공고, 격리된 공고는 `unknown`이다. 개찰 시각만으로 `opened`를 짐작하지 않는다(AGENTS 3·6).
- `closed` 찾기는 **새 함수**로 둔다. 지금 `open-auction-by-bid-number.ts`의 `findOpenAuctionByBidNo`는 eaT 관측 남기기(#272)와 함께 쓰므로
  고치지 않는다. 고치면 끝난 공고에도 관측이 붙는다. 완전 일치가 정확히 하나일 때만 인정하고, 아니면 `auction-not-found`다.
- 창을 마감 기준으로 두는 까닭: 장부는 개찰 달 기준이지만 확장은 공고번호로 찾는다. 마감과 개찰 사이에 있는 공고(개찰 전)도 `closed`로
  찾아 `개찰 전이에요`를 그려야 한다.
- `closed` 갈래는 값을 싣지 않는다. 값 표시 장부는 읽지도 쓰지도 않는다.
- 인가는 지금과 같다(세션·등록 소유).

배포 순서: Server를 먼저 배포한다. 요청 query도 strict라서 옛 server에 새 include를 보내면 400이 난다. 호환 operation(`getExtensionCompatibility`)은
판정 하나만 주므로 server 판을 알 수 없다. 그래서 확장은 새 include로 보내고 **400이면 옛 include(`business-value`)로 한 번 다시 묻고**
지금 상태로 그린다(분석 판 없음).

### 4.2 장부는 그대로 쓴다

`getOrganizationAuctionLedger?include=winner`(`PrincipalGuard`, 지난 12달, 개찰된 공고만). 새 operation을 만들지 않는다.

- 확장 `background/server-client.ts`와 `panel-requests.ts`의 union에 `organization-ledger` 요청을 더한다. `judge/server-facts.ts`가 계약
  schema로 확인해 `LedgerFact`(`answered`·`signed-out`·`forbidden`·`unavailable`)로 바꾼다.
- 캐시: 열린 공고의 지난 낙찰 판은 `organizationId`마다 10분 동안 기억한다(같은 학교 공고를 연달아 넣을 때 다시 부르지 않게). 끝난 공고
  상태는 캐시를 쓰지 않고 공고를 열 때마다 부른다. 바뀔 수 있는 끝난 공고 상태(`closed-before-opening`·`closed-waiting`)는 패널이 다시
  보이거나(`visibilitychange`) 패널 창이 초점을 받을 때(`focus`, 종일 열어 둔 패널에서는 보이기 신호가 오지 않는다)도 값과 장부를 다시
  부른다. 패널을 열어 둔 채 기다려도 결과가 들어오면 바뀌게 한다(주기적으로 부르지는 않는다). 사장님은 패널을 종일 열어 두므로, 오전에
  받은 장부로 오후 개찰 공고를 그리면 `아직 없어요`가 풀리지 않는다. 응답의 `asOf`가 캐시의 것보다 새로우면 캐시를 바꾼다.
- **응답 시간을 먼저 잰다.** `include=winner`는 명단을 한 번 더 읽어 무겁고, 줄 수는 그 학교 12달 공고 × 연결 사업장 수다(사업장 5곳
  넘는 고객이 있다). 구현 2 첫 단계에서 공고가 가장 많은 학교와 사업장이 가장 많은 계정으로 운영 응답 시간을 잰다(읽기 전용, 사이트 웹
  3초 예산과 같은 기준). 넘으면 장부에 opt-in 거르기(`auctionId` 하나, 또는 `floorRate`)를 더하는 안을 이 절에 덧붙이고 그 뒤에 판을 단다.
- 같은 하한율 안의 낙찰방식 코드(`eat:award-method`)를 장부 줄에 opt-in으로 더해 함께 거르는 일은 #563(기관 추이)과 같은 변경에서 정한다.
  그 전까지 패널은 거르는 조건을 이름으로 내세우지 않는다(§3.1).

### 4.3 업체 상세 링크(#554 뒤)

장부의 `winner`는 지금 이름뿐이다. #554가 업체 상세 주소를 정하면 `include=winner-id`처럼 opt-in으로 `winner.supplierPartyId`를 더하고,
그때 상호를 링크로 만든다. 주소와 id 공개 범위는 #554가 정한다. 이 기획은 링크 자리만 예약한다.

### 4.4 사이트 주소 열기

`panel-requests.ts`의 사이트 열기는 지금 background가 받는 `login | setup | home` 셋이다. 그 셋은 그대로 두고, 새 링크(`school`·`auction`)는
§3의 사이트 창 규칙대로 패널 페이지가 직접 연다. 학교 주소는 웹의 `buildSchoolRoute`(`apps/web/src/routing/school.ts`, 머리 주석이 "확장 학교 줄도 같은 주소를 쓴다"고 적는다)와 같은
꼴이어야 한다. 화면 주소의 주인은 웹의 `app/` 폴더와 생성된 route 타입이다(AGENTS 19). 그래서 경로 문자열을 만드는 순수 함수만 공용
모듈로 옮기고, 웹의 `routing/school.ts`는 그것을 감싸 route 타입으로 확인하는 시험을 둔다. 확장은 그 공용 함수만 쓰고 경로를 손으로
잇지 않는다(사본이 생기면 학교 화면 주소가 바뀔 때 확장만 깨진다). 첫 사업장이면 `firm`을 빼는 규칙은 호출하는 쪽이 정해 넘긴다.
공고 상세 `/auctions/{id}`도 같은 곳에 둔다. 사이트 origin은 지금 `sitePageUrl`처럼 runtime 설정에서 온다.

**공용 순수 함수가 갈 자리(지금 정한다).**
- **판정과 숫자**(`ownStateOf`, `shownRate`, `gapToWinning`의 수치, `belowNote`의 판정과 그 도우미 `scaled`·`gapText`)는 `packages/domain`에
  둔다. 계약의 `AuctionLedgerRowWire`를 import하지 않고, 비율 값을 domain의 의미 타입(`BaseRelativeBidRate`, 거리는 `PercentagePoints`)으로 받는 좁은 구조형을 입력으로 받는다(AGENTS 15: wire 문자열을 계층 경계로 넘기지 않는다). wire → brand 바꾸기는 web과 확장의 경계(장부 응답을 받는 자리)에서 한다. 그래야
  `packages/contracts → @eatbid/domain` 의존과 순환하지 않는다. 결과 판정과 반올림 규칙은 업무 판정이라 domain의 소유 범위다.
- **화면 글과 사이트 주소**(`낙찰과 차이 …%p`·`하한보다 …%p 아래`를 잇는 함수, 학교·공고 상세 경로 문자열)는 `packages/state-words`에 둔다.
  web과 확장이 함께 쓰는 고객 화면 말의 패키지이고 domain에만 의존한다. 확장은 구현 2에서 이 패키지에 의존을 더한다(지금은 없다).
  화면 주소의 주인은 웹의 `app/`과 생성된 route 타입이므로(AGENTS 19) 웹의 `routing/school.ts`가 이 함수를 감싸고, route 타입과 같은
  경로를 내는지 웹 시험이 확인한다.
- 새 패키지를 만들지 않으므로 ADR은 쓰지 않는다. `apps/web/src/entities/auction-ledger/utils/ledger-result.ts`는 옮긴 함수를 그대로 다시
  내보내, 이를 import하는 웹 파일(`load-auction-detail.ts`, `present-facts.ts`, `present-roster.ts`, `present-board.ts`,
  `present-school-chart.ts`, `present-eatbid-band.ts`, `present-school-notices.ts`, `report-numbers.ts`, today의 `present-notices.ts`·
  `present-summary.ts` 등)는 import를 바꾸지 않는다.
- 다만 `own.value`가 null이고 `won`이면 사이트 공고 상세 값 칸(`ownCell`)은 `unknown` 칸으로, 사이트 결과 화면은 `낙찰`과 빈 값 칸으로
  그린다. 패널은 결과 화면을 따른다.

## 5. 시험

- judge 단위: 장부 줄 묶기(사업장 겹침)·맞춘 사업장 줄 고르기·하한율 decimal 거르기·`winning` null 빼기·셋 자르기(건수는 두지 않음), `winner`·`winner.name`
  null → `업체 이름 없음`, `내 사업장` 표지(계정 사업장 `own.won`, 지난 낙찰·개찰 결과 둘 다, 개찰 결과에서 맞춘 사업장 자신이 땄으면 없음), 맞춘 사업장만 `linked=false` → `closed-facts`, 0건·`floorRate` null → 판 없음, `openedAt`의 KST
  날짜(자정 언저리 instant), 해 넘긴 날짜.
- 개찰 결과 문장 표(§3.2) 일곱 갈래를 web `ownStateOf`와 같은 고정값으로 돌려 두 결과가 같은지 본다. 특히 `own=null`이면서 `failed`이면
  문장 없음, `own.won=true`이면서 `belowFloor=true`이면 `낙찰`, `belowFloor=null`이고 낙찰 아님이면 `결과 모름`, `own.value=null`이면서
  `won=true`이면 `낙찰`과 빈 값 칸. 거리 줄(`낙찰과 차이`·`하한보다 N%p 아래`)과 null일 때 빠짐. `bidderCount=0`이면 참여 줄 없음. 다른 사업장 줄.
- 상태 순서: `amountAccess`가 `withheld`이면(까닭 무엇이든) 장부 요청이 나가지 않고, 까닭 `unavailable`은 `이용권 없음`으로 그리지
  않는다. 이용권 판정이 `stage`보다 먼저다(이용권 없는 끝난 공고는 단계 표지 없이 `이용권 없음`). `no-value`는 판 없이 `이 학교 전체 낙찰`
  링크만 둔다. `closed`이면 값 요청 뒤 장부 요청만 나간다. 옛 server의 400이면 옛 include로 한 번 더 묻고
  분석 판을 그리지 않는다.
- 끝난 공고 단계: `before-opening`·`cancelled`·`unknown`이 각각 `개찰 전이에요`·`공고취소`·`사이트에서 보기` 링크 한 줄로, `organizationId` null과
  계정 사업장 모두 `linked=false`가 "장부 못 부름"으로, 맞춘 사업장만 `linked=false`가 `closed-facts`로 간다. 안 넣은 공고의 유찰·결과 모름
  사실 줄. 내 결과가 `결과 모름`(`belowFloor` null)이어도 공고가 `awarded`이면 낙찰 업체·낙찰 값 줄이 있다. 끝난 공고는 캐시를 쓰지
  않는다(오전에 받은 장부가 있어도 다시 부른다).
- 장부 오류: 장부 요청이 `unavailable`이면 끝난 공고는 `개찰 결과를 불러오지 못했어요`와 `다시 시도`, 열린 공고는 지난 낙찰 판만 빠지고 값·넣기는 남는다.
  `다시 시도`가 장부를 한 번 더 부른다.
- 숫자 표기: 장부 값 89.2175가 사이트와 같은 89.218로, 거리 줄이 사이트 공고 상세 값 칸(`ownCell`·`belowNote`)과 같은 글로 나온다(같은 고정값을 두 쪽에 돌린다).
- 머리 줄: 공고를 옮기면 학교·공고명·공고번호 줄이 새 응답으로 바뀌고, 응답 전에는 앞 공고의 줄과 넣기 단추가 남지 않는다. 긴 학교 이름은
  줄바꿈된다.
- 판정 순서(§2): 한 응답이 한 상태에만 드는지 끝난 공고 조합 표(이용권 × `stage` × 기관 id × 사업장 이어짐 × 장부 응답 × 줄 유무)로
  돌린다. 맞춘 사업장 `linked=false` + 이 공고 줄 없음은 `closed-waiting`이다. `closed-waiting`은 패널이 다시 보일 때 장부를 다시 부른다.
- 집 안 사업장 낙찰: 다른 `linked` 사업장이 땄으면 첫 줄이 `낙찰`과 그 상호이고 맞춘 사업장 결과는 두 줄 꼴로 아래에 간다. 맞춘 사업장이
  땄으면 낙찰 업체·낙찰 값 줄이 없다.
- 사이트 창: 링크를 두 번 눌러도 사이트 창·탭이 하나이고, 패널을 닫았다 열어도(`tabs.query`) 쌓이지 않는다. 누른 뒤 eaT 창이 닫히거나
  최소화되지 않는다.
- 같은 공고, 다른 사업장: 같은 공고에서 eaT 로그인만 바꾸면 값 판의 업체 이름과 값이 새 응답으로 바뀌고, 앞 사업장의 값·넣기 단추가 남지
  않는다(머리 줄은 그대로라 이 시험이 따로 필요하다).
- 판의 첫 줄과 주인: 개찰 결과 판 첫 줄이 언제나 맞춘 사업장이고 `내 사업장` 표지가 없다. 주인이 다른 사업장일 때만 그 아래 주인 줄(`내 사업장`)이 있다. 주인 1~4 고르기, `closed-facts`는 첫 줄만 있고 결과 말·내 값이 없다.
- 재공고 머리 줄: 학교·공고명이 같고 공고번호 끝(차수)만 다른 두 공고를 차례로 열면 공고번호 줄이 바뀌고 앞 공고의 값·판이 남지 않는다.
- 다시 부르기: `closed-before-opening`·`closed-waiting`은 패널 `visibilitychange`와 `focus`에서 값과 장부를 다시 부른다. `closed-waiting`은
  마감 뒤 3일이 지나면 "단계 모름" 꼴이다.
- 접힘: 새 패널은 접힌 채, 같은 공고 안에서는 펼친 채, 공고를 옮기면 다시 접힘.
- 링크: 줄 링크·`이 학교 전체 낙찰`·`사이트에서 보기`를 누른 뒤에도 eaT 탭과 패널이 그대로다. 두 번 눌러도 사이트 탭은 하나다.
  같은 공고로 돌아오면 펼침이 그대로다.
- 넣은 공고(구현 4): 넣은 금액이 있으면 내 값이 주 숫자이고 넣기 단추가 없다.
- 장부: 새 판을 그려도 값 표시 장부 POST가 늘지 않는다(가짜 Server가 센다).
- e2e(가짜 eaT·가짜 Server): 연습 화면에 `phase=closed|opened`, `submitted`(이미 있음) 조합을 더하고, 가짜 Server에 장부 고정 응답을
  계약 schema로 확인해 둔다. 1366×768 + 400px 패널, 그리고 360px 패널에서 머리·값·넣기·접힌 지난 낙찰 줄이 첫 화면에 들어가는지 찍는다.
  같은 1366×768에서 eaT 쪽(약 966px) 입찰금액 칸과 동의 넷이 가로 스크롤 없이 보이는지도 함께 판정한다(가짜 eaT 연습 화면 기준).
- 고정값 숫자는 실제 장부처럼 둔다. 적격심사·1순위 포기 승계 공고에서는 낙찰 값이 하한 위 최저가 아닐 수 있으므로(`outcomeOf`, EAT-200)
  "하한 위면 내 값 > 낙찰 값" 같은 불변식을 시험에 넣지 않는다.
- 금지 검사·밖으로 나간 요청 0건 검사는 그대로 돈다.

## 6. 구현 순서(구현 issue 단위)

| 순서 | issue 초안 | 소유 경로 | 앞선 것 |
|---|---|---|---|
| 1 | 값 조회 `include=auction-context·amount-access·closed`(계약·server·시험, 끝난 공고 찾기는 새 함수, `stage` 대응표가 첫 산출물) + 개찰 뒤 장부 반영 시간 실측(§2의 3시간 기준) + `ownStateOf`·`shownRate`·`gapToWinning`·`belowNote`·`buildSchoolRoute`를 공용 순수 함수로 옮기기(§4.4) | `packages/domain`(판정·숫자)과 `packages/state-words`(화면 글·주소) 새 모듈, 다시 내보내는 `ledger-result.ts`와 웹 호출처의 import 바꾸기(`apps/web/src/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome.ts`, `apps/web/src/entities/auction-ledger/utils/**`, `apps/web/src/routing/school.ts`, `apps/web/src/app/(workspace)/auctions/[auctionId]/_values/utils/present-values.ts`·`_utils/base-rate.ts`, `apps/web/src/app/(workspace)/organizations/[organizationId]/_summary/utils/present-school-summary.ts`), `packages/contracts/src/api/v1/me/business-bid-value.*`, `apps/server/src/modules/procurement/{application,infrastructure/drizzle}/**`의 값 조회·끝난 공고 찾기(새 reader 포함), `apps/server/src/modules/procurement/presentation/http/business-bid-value.controller.ts`와 그 presenter, 새 reader를 잇는 `procurement.module.ts`, 같은 operation의 web 소비처 `apps/web/src/api/account/get-business-bid-value.ts`, `apps/server/src/testing/business-bid-value.e2e.test.ts`, 재생성되는 `openapi.json` | 없음 |
| 2 | 확장 머리 줄(학교·공고명·공고번호) + 이 학교 지난 낙찰 판(접힘·열 머리·줄 링크·`내 사업장`·`이 학교 전체 낙찰`) + 사이트 열기 넓히기(탭 하나 다시 쓰기) + `STORE.md` 기능 설명·권한 사유 + ui-words에 `이 학교 지난 낙찰`·`이 학교 전체 낙찰`·`사이트에서 보기`·`개찰일`·`개찰 결과`·`내 사업장` 쓰임을 더하고 `낙찰 업체` 줄 고치기(122행이 쓰지 않는 말로 두지만 사이트·패널이 쓴다). `render.ts`(지금 255줄)와 `judge/panel-view.ts`(지금 222줄)는 새 판·상태를 더하기 전에 판·상태 갈래마다 모듈로 나눈다(AGENTS 18). 첫 단계는 장부 응답 시간 실측(§4.2) | `apps/extension/src/{judge,panel,background}`, `apps/extension/src/entrypoints/practice/main.ts`(연습 화면), `apps/extension/src/eat-adapter/eft-info-samples.fixture.ts`, `apps/extension/e2e/**`, `apps/extension/fake-eat/**`, `apps/extension/STORE.md`, `apps/extension/package.json`(`@eatbid/state-words` 의존 추가, 번들 크기·금지 검사 확인), `docs/product/ui-words.md` | 1 배포 |
| 3a | 확장 끝난 공고 단계 표지(`closed-before-opening`·`closed-cancelled`·`closed-waiting`, 장부 못 부름) + `not-offered` 표지 연결 + 사업장 목록 `supplier.kind` 싣기 + 판정 실패·장부 오류의 `block.read-failed` 꼴 + state-words(`eat.closed-waiting`·개찰 전·공고취소, `eat.open-detail` 글 맞추기, `value.not-offered` 둘째 줄을 확장에서 빼는 까닭 적기: 학교는 머리에 있고 이 상태는 하한율 88% 말고도 참여 수 부족·순번 없음에서 나온다) | 같은 확장 경로, `docs/product/state-words.md`(98행의 확장 패널 머리 설명을 "머리는 학교·공고명·공고번호, 업체는 값 판 첫 줄"로 고친다), `packages/state-words/src/customer-states.ts`(새 상태 글), `packages/state-words/src/art.ts`와 그림 자산(새 상태의 그림 열쇠. 열쇠 이름은 3a 시작 전에 디자이너가 묶음 G 안에서 정한다) | 2(같은 파일이라 이어서). 첫 시험은 `closed` 표본으로 사업장 맞추기(§2). 3시간 기준과 상관없다 |
| 3b | 개찰 결과 판(`closed`·`closed-facts`, 결과 다섯 말·거리 줄·다른 사업장 줄·집 안 사업장 낙찰이 주인인 판) | 같은 확장 경로 | 3a, 1의 장부 반영 시간이 3시간 안 |
| 4 | 확장 넣은 공고 화면(내 값 주 숫자, 넣기 단추 숨김) | 같은 확장 경로 | 3a, §3.3 앞 조건 둘(관측 표 확인, §7 확인 1) |
| 5 | 낙찰 업체 상호 링크 | 확장 + 장부 계약 `include=winner-id` | #554 업체 상세 |

머리 줄과 지난 낙찰을 먼저 하는 까닭: 가장 자주 보는 열린 공고 화면이고, 머리 줄은 엉뚱한 공고에 넣는 사고를 막는다. 끝난 공고에서
`아직 계산 전이에요`가 뜨는 지금 잘못은 바로 다음 단계(3a)에서 판과 떼어 먼저 고친다. ui-words·state-words는 다른 기획 세션(#563 등)도
고치는 공유 문서라, 그 단계의 PR 직전에 origin/main을 받아 겹침을 확인한다. 2~4는 같은 확장 파일을 고치므로 한 사람이 차례로 한다(AGENTS 20).

**역할 분리(2026-12-10 사장님 지시).** 단계마다 구현자와 리뷰어는 다른 세션이다.
- 리뷰어는 그 구현에 손대지 않은 세션이다. 반증 리뷰 하나와 사장님 실사용 관점 리뷰 하나를 둔다.
- 리뷰어에게는 산출물과 요구사항(이 명세·PDR-0023·issue 인수 기준)만 준다. 결론이나 "통과시켜 달라"는 말은 주지 않고 "왜 틀렸는지 찾아라"로
  맡긴다.
- 고친 결과는 처음 리뷰어가 아니라 새 리뷰어가 다시 본다.
- 화면이 바뀌는 단계(2·3·4)는 시안과 실기동 스크린샷의 대조를 리뷰 범위에 넣는다.

## 7. 사장님 확인

1. **이미 넣은 공고 상세에서 eaT 금액 칸이 어떻게 보이나요?** 넣은 금액으로 차 있는지, 잠기는지 알아야 합니다. 추천: 다음에 넣은 공고 하나를
   열 때 화면 캡처 한 장만 주세요. 그 전까지 넣은 공고 화면(순서 4)은 만들지 않고 패널은 지금 그대로입니다. 저희는 eaT에 접속해 보지
   않습니다.
2. **개찰 결과는 eaT 어느 화면에서, 개찰 뒤 몇 시쯤 보시나요?** 내공고현황에서 공고 상세를 여시는지, 따로 개찰결과 메뉴를 쓰시는지에 따라
   개찰 결과 판(구현 3b)이 실제로 보일지가 갈립니다. 패널은 공고 상세에서만 결과를 보입니다. 보시는 시각은 우리 결과가 그때까지 차 있어야
   하는 기한이 됩니다. 추천: 다음 개찰 날 결과를 확인하실 때 어느 메뉴로, 몇 시쯤 가시는지 한 줄만 알려 주세요. 개찰결과 메뉴라면 그
   화면에서도 공고번호를 읽을 수 있는지 저희가 실측 자료로 먼저 봅니다.
3. **eaT 이용약관에 화면 내용 읽기를 막는 조항이 있나요?** #227부터 열려 있던 질문입니다. 이번 버전은 읽는 값이 늘지 않지만, 공개 전에 한
   번 보셔야 합니다. 추천: 약관 페이지 주소나 캡처를 주시면 저희가 읽고 정리합니다.

(앞 판의 "끝난 공고 상세에서 사업자번호가 보이나요"는 2026-12-06 실측으로 답이 있어 뺐고, 구현 3의 첫 시험으로 확인한다(§2). "#565 본문의
'입력 금지'와 ADR 0077" 질문은 바꿀 것이 없어 뺐다. 이 기획은 0077의 누를 때 한 칸 채우기를 그대로 둔다.)
