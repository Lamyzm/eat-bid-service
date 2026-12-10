---
id: PRODUCT-EXTENSION-NEXT-SPEC
status: draft
canonical_for: extension-next-version-spec
last_reviewed: 2026-12-10
review_trigger: extension-panel-state-or-ledger-contract-change
---

# 확장 다음 버전 명세 — 화면·계약·구현 순서 (#565)

결정: [PDR-0023](../decisions/0023-extension-panel-per-eat-screen.md)(Proposed). 까닭과 흐름: [`plan.md`](plan.md). 이 문서는 구현 issue가
그대로 가져갈 화면 상태, 계약 초안, 시험, 순서를 적는다. 구현은 새 기능 멈춤(2026-12-10)이 풀린 뒤다.

시안: https://claude.ai/artifact/FxgjJFsRTJVYvBdY788YVb

## 1. 바뀌지 않는 것

- eaT에 쓰는 곳은 `eat-adapter/fill-amount.ts` 하나다. ADR 0077 다섯 조건과 금지 검사(`scripts/forbidden-scan.mjs`)는 그대로다.
- eaT에 보내는 요청은 0건이다. 페이지 쪽 스크립트가 읽는 자리(`read-nexacro.ts`)는 늘지 않는다.
- manifest 권한(`sidePanel`, `contextMenus`, 사이트 origin host 권한 하나)은 그대로다. 새 탭 열기(`chrome.tabs.create`)는 권한이 필요 없다.
- Server로 보내는 값은 그대로다. eaT 관측 POST(#272)가 싣는 셋만 보낸다. 그래서 `/privacy`와 `STORE.md`는 고치지 않는다.
- 값 표시 장부(`bid_display_record`, ADR 0068)는 값 판에만 남는다. 새 판(지난 낙찰·개찰 결과·내 값 줄)은 장부에 쓰지 않는다.

## 2. 패널 상태

`apps/extension/src/judge/panel-view.ts`의 `PanelBody`에 넣는 순서다. 앞 단계가 막히면 뒤 요청은 나가지 않는다는 규칙은 그대로다.
값 응답에 `auction`이 있는 상태(아래 표에서 "머리"라 적은 것)는 업체 이름 아래에 학교 이름과 공고번호를 둔다(§3.0). `auction`이 없는
상태(`auction-not-found`에서 온 `아직 계산 전이에요`, 목록 화면)는 지금처럼 머리 줄이 없다.

| 상태 | 언제 | 패널(위에서 아래) | 새 요청 |
|---|---|---|---|
| `value`(바뀜) | 열린 공고, 값 있음 | 머리 → eatbid 값 → 넣기·복사 → **이 학교 지난 낙찰**(접힘) | 장부 1회(학교마다 캐시) |
| `value` 넣음(바뀜) | 열린 공고, 값 있음, 페이지가 넣은 금액을 줌 | 머리 → eatbid 값 → 내 값 줄 → `복사`(보조) → 지난 낙찰(접힘) | 장부 1회 |
| `no-value` 계산 전(바뀜) | 열린 공고, `access=granted`, `not-computed` | 머리 → `아직 계산 전이에요` → 지난 낙찰(접힘) | 장부 1회 |
| `no-value` 그 밖 | `not-offered`·`unpriced`·`auction-not-found` 등 지금 있는 표지 | 지금 그대로. 분석 판 없음 | 없음 |
| 이용권 없음 | `access=withheld` | 머리 → 지금 표지(`이용권 없음` 또는 `이용권 만료`, state-words가 가름). 분석 판 없음 | 없음 |
| 판정 실패 | `access=unavailable` | 머리 → 지금의 `unavailable` 표지(state-words). 분석 판 없음 | 없음 |
| `closed` **새** | 끝난 공고, `access=granted`, 장부에 그 공고 줄 있음 | 머리 → **개찰 결과**(결과 문장 / 내 값 / 낙찰 값·낙찰 업체·참여 N곳) | 장부 1회 |
| `closed-waiting` **새** | 끝난 공고, `access=granted`, 장부에 그 공고 줄이 아직 없음 | 머리 → [내 값 줄] → `eatbid에 개찰 결과가 아직 없어요` | 장부 1회 |
| `not-detail` | eaT 목록 화면 | `eaT 공고 상세를 열어 주세요`(state-words `eat.open-detail`. 지금 `render.ts`의 `공고 상세 아님`은 구현 3에서 이 말로 맞춘다) | 없음 |

- **이용권 판정은 서버가 갈래마다 싣는다.** §4.1의 `access`(`granted`·`withheld`·`unavailable`)다. 확장은 분석 판(장부 요청)을
  `granted`일 때만 연다. 값 없음 까닭(`not-computed`)으로 짐작하지 않는다. 기초금액이 없으면 서버가 이용권을 묻기 전에 `not-computed`를
  내기 때문이다(`decide-business-value.ts`). `unavailable`은 이용권을 읽지 못한 것이라 `이용권 없음`으로 그리지 않는다
  (`auction-amount-access.ts`: 모르는 것을 없다고 말하지 않는다). 장부 operation 자체는 이용권을 묻지 않으므로(`PrincipalGuard`)
  이 판정이 확장 쪽 분석 판의 문이다. 서버에서 막는 일은 별도 issue다(PDR-0023 결정 8). 이용권 원천은 ADR 0089다.
- 장부 줄은 사업장 수만큼 겹친다. 개찰 결과는 **패널이 맞춘 사업장(`businessId`)의 줄**만 쓴다. 지난 낙찰 판은 `auctionId`로 묶어 공고
  하나에 한 줄로 센다(낙찰 값·낙찰 업체는 사업장과 상관없이 같다). `내 사업장` 표지는 그 공고의 줄 중 하나라도 `own.won`이면 붙는다.
  개찰 결과 판의 낙찰 업체 줄에도 같은 규칙으로 붙는다. 다만 패널이 맞춘 사업장 자신이 땄으면(결과 문장이 `낙찰`) 붙이지 않는다.
- 장부가 빈 배열이거나(워크스페이스에 원본 업체와 이어진 사업장이 없음, `get-auction-ledger.ts`) 맞춘 사업장의 줄이 없으면 분석 판을
  그리지 않는다. 끝난 공고에서는 `closed-waiting`으로 그린다. 빈 판이나 "자료 없음" 표지를 두지 않는다.
- 같은 낙찰방식(하한율)의 지난 낙찰이 0건이면 지난 낙찰 판을 그리지 않는다. `이 학교 첫 공고예요`는 쓰지 않는다(다른 하한율이나 12달 전
  공고가 있을 수 있어 거짓말이 된다). 이 공고의 `floorRate`를 모르면(null) 판을 그리지 않는다.
- 끝난 공고를 찾는 창은 **마감 12달**이다(§4.1). 우리가 수집하지 못한 끝난 공고는 서버가 `auction-not-found`를 내고, 확장은 지금처럼
  `아직 계산 전이에요`를 보인다.
- `closed-waiting`이 얼마나 이어지는지는 수집 지연(eaT 개찰 뒤 96~135분, 2026-10 실측)에 장부 원천(`mart.org_round_summary`의 활성
  build)이 새로 만들어지는 주기가 더해진다. 구현 1에서 그 주기를 재어 여기에 적는다. 화면에는 시각을 적지 않는다.
- 끝난 공고 상세(`EPTM300M02`)는 2026-12-06 로그인 실측에서 `ds_eftInfo`(`BID_ABLE_YN=N`)를 주었고, 상세 응답 표본 둘 모두 `ds_brNo`
  (BRNO)를 실었다(`F:/eatbid-local/eat-capture/snapshots/screens-logged-in.md`, `detail-response-shape.json`). 표본이 개찰 공고의 것인지
  파일 키로는 단정하지 못하므로 구현 3은 `eft-info-samples.fixture.ts`의 `closed` 표본으로 첫 시험을 만들어 확인한다. 주지 않으면 지금처럼
  `checking`·`not-detail` 쪽으로 떨어지고 `closed` 상태는 그려지지 않는다.

## 3. 화면 명세

글자 단과 토큰은 지금 패널(`src/panel/panel.css`, #240 토큰)을 그대로 쓴다. 글자 단은 14·17·24·32px 넷이고 단추는 48px다. 초록은 쓰지
않는다. 숫자는 모두 `tabular-nums`, 넣기 단추는 지금처럼 상호만 줄이고 `금액 칸에 넣기`는 줄이지 않는다(`.bn`·`.bl`).
`사이트에서 보기`와 줄 링크는 새 탭이고 화살표는 `aria-hidden` 그림이다.

### 3.0 머리 줄

```
가나푸드                                   24px 800
가나다라초등학교병설유치원                  17px 700 ink, 줄이지 않고 줄바꿈
E261204-706627-0                           14px ink-2, tabular
```

- 원천: 값 응답의 `auction.organizationLabel`·`auction.displayBidNo`. 응답 전(`checking`)에는 두 줄을 두지 않는다. 공고를 옮기면 앞
  공고의 줄을 지우고 새 응답을 기다린다. `organizationLabel`이 null이면 학교 줄을 빼고 공고번호만 둔다.
- 까닭: 탭을 바꾸거나 eaT 화면이 늦게 바뀔 때 앞 공고의 패널이 남아 있으면 사장님이 알아챌 길이 없다(PDR-0023 결정 2). 사장님은 학교
  이름으로 공고를 구별하므로 학교 이름이 공고번호보다 크고 진하다. 같은 학교의 초등학교·병설유치원 공고를 가르려면 학교 이름을 줄이지
  않는다.

### 3.1 이 학교 지난 낙찰 판

접힘(기본):

```
┌ 이 학교 지난 낙찰 · 같은 낙찰방식 20건 · 최근 12달 ▾ ┐   누름 줄 전체 최소 44px(400px 폭에서 두 줄, `·` 뒤에서만 바꿈), 17px 700 ink
└──────────────────────────────────────────────────┘
```

펼침:

```
┌ 이 학교 지난 낙찰 · 같은 낙찰방식 20건 · 최근 12달 ▴ ┐
│ 예정가격의 90% 이상 입찰가 중 최저가 낙찰           │   14px ink-2(eaT 낙찰방식 글 그대로, 줄바꿈 허용)
│ 개찰일   낙찰 업체                 낙찰 값          │   열 머리, 14px ink-3, 화면에 보임(줄 링크 이름에 같은 말이 있어 `aria-hidden`)
│ 11-21   가나축산                   89.218%  ↗       │   줄 전체가 링크, 높이 44px, 날짜 14px ink-3, 상호 17px(말줄임), 낙찰 값 17px 700
│ 10-30   다라식품  내 사업장        89.904%  ↗       │   `내 사업장` 14px 700 ink-2 표지
│ 10-02   가나축산                   88.977%  ↗       │
│                                  사이트에서 보기 ↗  │   14px, 누름 높이 44px
└──────────────────────────────────────────────────┘
```

- 접고 펼치기는 `<details>`/`<summary>`(또는 `aria-expanded` 단추)다. 펼침 여부는 **패널 전체에 하나**로 기억한다(학교마다가 아니다).
  한 번 펼치면 패널을 닫을 때까지 공고를 옮겨도 펼친 채다. 새로 연 패널은 접힌 채로 시작한다. 공고마다 모양이 바뀌지 않게 하려는 것이다.
- 하한율을 부르는 말: ui-words는 `하한율 90%`를 쓰지 않고 eaT 낙찰방식 글(`예정가격의 90% 이상 입찰가 중 최저가 낙찰`)을 공고 정보 줄에만
  둔다. 그래서 접힌 줄은 `같은 낙찰방식`이라 하고, 펼친 판의 첫 줄에 eaT 글을 둔다. 원천은 이 공고의 eaT 낙찰방식 글이며, 장부 줄은
  `floorRate`로 거른다.
- 줄 집합: `getOrganizationAuctionLedger?include=winner`의 `rows`를 `auctionId`로 묶고, 이 공고와 `floorRate`가 **decimal로** 같고
  `outcome.state = awarded`이며 `outcome.winning`이 있는 줄만 남겨 개찰일 최근순으로 셋을 자른다. 건수(`20건`)는 자르기 전 그 줄 수다.
  `winning`이 null인 낙찰 줄은 세지도 그리지도 않는다. 이 건수는 새로 세는 지표가 아니라 장부 줄을 거른 수다. 장부의 근거 칸(`asOf`·
  계산 버전)은 패널 자료에 함께 들고, 어디에 보일지는 #564가 정한다.
- 숫자 범위(최저~최고)·평균은 두지 않는다. 이 판은 비교 집단(PDR-0007: 하한율·낙찰방식·명단 범위)이 아니라 그 학교 최근 결과 몇 줄이다.
- `최근 12달`은 장부 창이다(개찰 KST 달 12개, 이번 달 포함).
- 날짜는 `openedAt`(instant)을 KST 날짜로 옮긴 `MM-DD`. 이번 해가 아닌 줄은 `YY-MM-DD`(창이 이번 달 포함 12달이라 1~11월에만 생긴다).
- 값은 `outcome.winning.rate`(기초금액 대비 %, 소수 셋째 자리). 사정률을 섞지 않는다.
- 낙찰 업체 상호: `winner.name`. `winner`나 `winner.name`이 null이면 상호 칸을 비운다(기호를 두지 않는다). 업체 상세(#554)가 생기고
  장부가 업체 id를 주면 상호가 그 링크가 된다(§4.3). 그 전에는 줄 링크가 공고 상세로 간다.
- 줄 링크: 사이트 공고 상세 `/auctions/{auctionId}`. 접근성 이름은 `개찰일 상호 낙찰 값 N%`를 잇는다.
- `사이트에서 보기`: 사이트 학교 화면 `/organizations/{organizationId}?firm={businessId}`. 학교 화면은 지금 하한율로 거르지 않으므로 건수가
  다르다. 학교 화면에 같은 거르기를 둘지는 #563이 정한다.

### 3.2 개찰 결과 판

```
┌ 개찰 결과                         사이트에서 보기 ↗ ┐
│ 하한 위                                             │   32px 800(판의 주인, 머리 업체 이름 24px보다 크다)
│ 내 값          89.341%                              │   줄 높이 44px, 17px 700
│ ───────────────────────────────────────────────── │
│ 낙찰 값        89.218%                              │   17px 700
│ 가나축산 · 참여 14곳                                 │   17px ink-2, 내 사업장이 땄으면 상호 뒤에 `내 사업장`
└──────────────────────────────────────────────────┘
```

- 결과 문장은 ui-words가 정한 **결과 다섯 말**(`낙찰`·`하한 위`·`하한미달`·`유찰`·`결과 모름`)을 사이트 결과 화면과 같게 쓴다. 맞춘
  사업장 줄에서 위에서부터 먼저 맞는 것 하나다.

  | 조건 | 문장 | 내 값 줄 |
  |---|---|---|
  | `outcome.state = undetermined` | `결과 모름` | `own`이 있으면 |
  | `outcome.state = failed` | `유찰` | `own`이 있으면 |
  | `own`이 null(이 사업장이 넣지 않음) | 문장 없음 | 없음(ui-words `안 넣음`: 칸을 비운다) |
  | `own.won` | `낙찰` | 있음 |
  | `own.belowFloor` | `하한미달` | 있음 |
  | 그 밖(`belowFloor`가 false 또는 null) | `하한 위` | 있음 |

  `own.won`을 `belowFloor`보다 먼저 본다. `belowFloor`는 그 사업장의 가장 낮은 줄로, `won`은 하한 위 줄로 정하므로 둘 다 참일 수 있다
  (`auction-ledger-row.ts`의 `wonBy`). `낙찰`도 같은 ink다. 초록·빨강을 쓰지 않는다. 문장 뒤에 까닭이나 위로를 붙이지 않는다.
- `내 값`: `own.value`(기초금액 대비 %). `own`은 있는데 `own.value`가 null이면(예정가격 미관측) 줄은 두고 값 칸을 비운다.
- 낙찰 값·낙찰 업체·참여 수(`bidderCount`): 장부의 이 공고. 상호가 null이면 상호를 빼고 `참여 N곳`만 둔다. `bidderCount`가 0이면
  (명단 미관측) `참여 N곳`을 뺀다. 유찰·결과 모름이면 낙찰 값 줄을 그리지 않고 `참여 N곳`만 남긴다.
- **eatbid 값 줄은 두지 않는다.** 장부의 `eatbid`는 개찰 달 전에 미리 계산한 학습 값이라 계산식·집 안 조율 값을 받은 사업장에서는 패널에
  뜬 값과 다르다. 값 표시 장부(ADR 0068)에 등록 사업장 id·자리 순번·화면 열이 생기면 가장 먼저 되살릴 줄이다(PDR-0023 결정 4).
- 순위·차이 문장은 두지 않는다. 장부에 순위가 없고, 차이 문장은 설명투다.
- `사이트에서 보기`: 사이트 공고 상세 `/auctions/{auctionId}`.

### 3.3 내 값 줄(이미 넣은 공고)

열린 공고에서는 값 판 안 값 아래, `closed-waiting`에서는 머리 아래에 판 없이(넣은 뒤 대조 줄 `.done` 꼴) 둔다. 넣은 뒤 대조 줄(#271의 `.cmp`)과 같은 꼴이다.

```
내 값   89.104%   3,528,518원
eatbid 값과 다르게 넣음
```

(예시는 기초금액 3,960,000원. 89.217%는 3,532,993원이다. 실제 셈과 끝수 처리는 `judge/eat-amount.ts`를 따른다.)

- 원천: 페이지 쪽이 이미 읽는 `ds_eftInfo.EFT_ALL_AMT`(#272). %는 eaT 표시와 같은 셈(`judge/eat-amount.ts`). 페이지가 주지 않으면 줄이 없다.
- 비교 대상은 **지금 패널에 뜬 eatbid 값**이다(#271과 같다). 같으면 `eatbid 값과 같게 넣음`, 다르면 `eatbid 값과 다르게 넣음`.
  `closed-waiting`에는 비교 줄을 두지 않는다(끝난 공고에는 패널 값이 없다).
- 열린 공고에서 이 줄이 있으면 파란 주 단추를 두지 않는다. `복사`만 흰 보조 단추로 둔다(§7 확인 1 전까지). 이 화면이 할 일은 행동이 아니라
  확인이라서다. 집 안 두 사업장 값을 맞추느라 일부러 다르게 넣은 공고에서도 "다시 넣으라"로 읽히지 않게 한다.

### 3.4 목록·그 밖

목록 화면, eaT 아닌 탭, 로그인 안 됨, 등록 안 됨은 지금 그대로다.

## 4. 계약 초안

AGENTS 19에 따라 모두 `packages/contracts` operation이 소유한다. 응답 key 추가는 옛 확장·옛 server가 섞여도 깨지지 않게 opt-in
`include`로만 한다(`docs/architecture/time-and-value-contracts.md` 응답 호환 절).

### 4.1 `getMyBusinessBidValue`의 `include`를 넓힌다

지금: `include: z.literal("business-value").optional()`.

초안: 같은 key를 여러 번 받는 배열(선례 `bid-board.operations.ts`의 include preprocess)로 바꾸고 값을 넷으로 둔다.

| include 값 | 응답에 더하는 것 |
|---|---|
| `business-value` | 지금 그대로(`valued` state) |
| `organization` | 모든 갈래의 `auction.organizationId`(양의 정수 문자열, optional). 서버의 공고 기록이 이미 가진 값을 낸다 |
| `access` | `auction`이 있는 모든 갈래의 `access`(`granted`·`withheld`·`unavailable`). 계정 이용권 판정(ADR 0089, `auction-amount-access.ts`)을 값 없음 까닭과 따로 낸다 |
| `closed` | 열린 공고에서 못 찾았을 때 **마감 KST 달 12개(이번 달 포함)** 창의 끝난 공고에서 공고번호 완전 일치 하나를 찾아 새 state `closed`로 낸다 |

```ts
// business-bid-value.response.ts 초안 — 같은 family 안의 safeExtend만 쓴다(AGENTS 16)
// 공용 머리 자체를 넓혀 모든 갈래가 organizationId를 실을 수 있게 한다(include=organization일 때만 채움).
export const businessBidValueAuctionSchema = bidBoardRowSchema.pick({ /* 지금 다섯 */ })
  .safeExtend({ organizationId: positiveBigintTextSchema.optional() });
const accessSchema = z.enum(["granted", "withheld", "unavailable"]); // include=access일 때만 각 갈래에 optional로 실린다
// state 갈래 하나 더(include=closed일 때만 나온다)
z.strictObject({
  state: z.literal("closed"),
  auction: businessBidValueAuctionSchema,
  access: accessSchema.optional(),
})
```

- `withheld`의 세부(없음·만료)는 지금 열린 공고 값 응답이 가르는 방식(state-words `value.pass-waiting`·`value.pass-ended`, 계획된
  `include=reason` #378)을 그대로 따른다. 이 초안은 세 값만 더하고 세부 어휘를 새로 만들지 않는다.
- `closed` 찾기는 **새 함수**로 둔다. 지금 `open-auction-by-bid-number.ts`의 `findOpenAuctionByBidNo`는 eaT 관측 남기기(#272)와 함께 쓰므로
  고치지 않는다. 고치면 끝난 공고에도 관측이 붙는다. 완전 일치가 정확히 하나일 때만 인정하고, 아니면 `auction-not-found`다.
- 창을 마감 기준으로 두는 까닭: 장부는 개찰 달 기준이지만 확장은 공고번호로 찾는다. 마감과 개찰 사이에 있는 공고(개찰 전)도 `closed`로
  찾아 `closed-waiting`을 그려야 한다.
- `closed` 갈래는 값을 싣지 않는다. 값 표시 장부는 읽지도 쓰지도 않는다.
- 인가는 지금과 같다(세션·등록 소유).

배포 순서: Server를 먼저 배포한다. 요청 query도 strict라서 옛 server에 새 include를 보내면 400이 난다. 호환 operation(`getExtensionCompatibility`)은
판정 하나만 주므로 server 판을 알 수 없다. 그래서 확장은 새 include로 보내고 **400이면 옛 include(`business-value`)로 한 번 다시 묻고**
지금 상태로 그린다(분석 판 없음).

### 4.2 장부는 그대로 쓴다

`getOrganizationAuctionLedger?include=winner`(`PrincipalGuard`, 지난 12달, 개찰된 공고만). 새 operation을 만들지 않는다.

- 확장 `background/server-client.ts`와 `panel-requests.ts`의 union에 `organization-ledger` 요청을 더한다. `judge/server-facts.ts`가 계약
  schema로 확인해 `LedgerFact`(`answered`·`signed-out`·`forbidden`·`unavailable`)로 바꾼다.
- 패널은 `organizationId`마다 한 번만 부르고 패널이 열려 있는 동안 기억한다. 공고를 옮겨도 같은 학교면 다시 부르지 않는다.
- **응답 시간을 먼저 잰다.** `include=winner`는 명단을 한 번 더 읽어 무겁고, 줄 수는 그 학교 12달 공고 × 연결 사업장 수다(사업장 5곳
  넘는 고객이 있다). 구현 2 첫 단계에서 공고가 가장 많은 학교와 사업장이 가장 많은 계정으로 운영 응답 시간을 잰다(읽기 전용, 사이트 웹
  3초 예산과 같은 기준). 넘으면 장부에 opt-in 거르기(`auctionId` 하나, 또는 `floorRate`)를 더하는 안을 이 절에 덧붙이고 그 뒤에 판을 단다.

### 4.3 업체 상세 링크(#554 뒤)

장부의 `winner`는 지금 이름뿐이다. #554가 업체 상세 주소를 정하면 `include=winner-id`처럼 opt-in으로 `winner.supplierPartyId`를 더하고,
그때 상호를 링크로 만든다. 주소와 id 공개 범위는 #554가 정한다. 이 기획은 링크 자리만 예약한다.

### 4.4 사이트 주소 열기

`panel-requests.ts`의 사이트 열기는 지금 `login | setup | home` 셋이다. `school`(organizationId, businessId)과 `auction`(auctionId)을
더한다. 주소는 지금 `sitePageUrl`처럼 확장이 사이트 origin 위에 만든다. Next 화면 URL의 소유는 `app/` file-system이므로, 웹의
`routing/school.ts`·공고 상세 경로가 바뀌면 확장 e2e의 주소 단언이 깨지게 시험을 둔다.

## 5. 시험

- judge 단위: 장부 줄 묶기(사업장 겹침)·맞춘 사업장 줄 고르기·하한율 decimal 거르기·`winning` null 빼기·셋 자르기·건수, `winner`·`winner.name`
  null → 상호 칸 비움, `내 사업장` 표지(다른 사업장 `own.won`, 지난 낙찰·개찰 결과 둘 다), 0건·`floorRate` null → 판 없음, `openedAt`의 KST
  날짜(자정 언저리 instant), 해 넘긴 날짜.
- 개찰 결과 문장 표(§3.2) 여섯 갈래. 특히 `own.won=true`이면서 `belowFloor=true`이면 `낙찰`, `own=null`이면 문장·내 값 줄 없음,
  `own.value=null`이면서 `won=true`이면 `낙찰`과 빈 값 칸. `bidderCount=0`이면 참여 줄 없음.
- 상태 순서: `access`가 `withheld`·`unavailable`이면 장부 요청이 나가지 않고 `unavailable`은 `이용권 없음`으로 그리지 않는다. 기초금액 없는
  `not-computed`에서도 `access`로만 판을 연다. `closed`이면 값 요청 뒤 장부 요청만 나간다. 옛 server의 400이면 옛 include로 한 번 더 묻고
  분석 판을 그리지 않는다.
- 머리 줄: 공고를 옮기면 학교·공고번호 줄이 새 응답으로 바뀌고, 응답 전에는 앞 공고의 줄이 남지 않는다. 긴 학교 이름은 줄바꿈된다.
- 접힘: 새 패널은 접힌 채, 한 번 펼치면 다른 학교 공고로 옮겨도 펼친 채.
- 넣은 공고: 내 값 줄이 있으면 넣기 단추가 없고 `복사`가 보조 꼴이다.
- 장부: 새 판을 그려도 값 표시 장부 POST가 늘지 않는다(가짜 Server가 센다).
- e2e(가짜 eaT·가짜 Server): 연습 화면에 `phase=closed|opened`, `submitted`(이미 있음) 조합을 더하고, 가짜 Server에 장부 고정 응답을
  계약 schema로 확인해 둔다. 1366×768 + 400px 패널, 그리고 360px 패널에서 머리·값·넣기·접힌 지난 낙찰 줄이 첫 화면에 들어가는지 찍는다.
- 고정값 숫자는 실제 장부처럼 둔다. 적격심사·1순위 포기 승계 공고에서는 낙찰 값이 하한 위 최저가 아닐 수 있으므로(`outcomeOf`, EAT-200)
  "하한 위면 내 값 > 낙찰 값" 같은 불변식을 시험에 넣지 않는다.
- 금지 검사·밖으로 나간 요청 0건 검사는 그대로 돈다.

## 6. 구현 순서(구현 issue 단위)

| 순서 | issue 초안 | 소유 경로 | 앞선 것 |
|---|---|---|---|
| 1 | 값 조회 `include=organization·access·closed`(계약·server·시험, 끝난 공고 찾기는 새 함수) + mart 반영 주기 실측 | `packages/contracts/src/api/v1/me/business-bid-value.*`, `apps/server/src/modules/procurement/{application,infrastructure/drizzle,http}/**`의 값 조회·끝난 공고 찾기(새 reader 포함), controller·presenter, 재생성되는 `openapi.json` | 없음 |
| 2 | 확장 머리 줄(학교·공고번호) + 이 학교 지난 낙찰 판(접힘·열 머리·줄 링크·`내 사업장`) + 사이트 열기 넓히기. 첫 단계는 장부 응답 시간 실측(§4.2) | `apps/extension/src/{judge,panel,background}`, `docs/product/ui-words.md` | 1 배포 |
| 3 | 확장 끝난 공고 상태(`closed`·`closed-waiting`) + 개찰 결과 판 + state-words(`eat.closed-waiting`, §3.2 `auction.not-collected`의 확장 연결, `eat.open-detail` 글 맞추기) | 같은 확장 경로, `docs/product/state-words.md` | 2(같은 파일이라 이어서). 첫 시험은 `closed` 표본으로 `ds_brNo` 확인(§2) |
| 4 | 확장 내 값 줄 + 넣은 공고의 보조 `복사` | 같은 확장 경로 | 3, §7 확인 1 |
| 5 | 낙찰 업체 상호 링크 | 확장 + 장부 계약 `include=winner-id` | #554 업체 상세 |

머리 줄과 지난 낙찰을 먼저 하는 까닭: 가장 자주 보는 열린 공고 화면이고, 머리 줄은 엉뚱한 공고에 넣는 사고를 막는다. 끝난 공고에서
`아직 계산 전이에요`가 뜨는 지금 잘못은 바로 다음 단계(3)에서 고친다. 2~4는 같은 확장 파일을 고치므로 한 사람이 차례로 한다(AGENTS 20).

**역할 분리(2026-12-10 사장님 지시).** 단계마다 구현자와 리뷰어는 다른 세션이다.
- 리뷰어는 그 구현에 손대지 않은 세션이다. 반증 리뷰 하나와 사장님 실사용 관점 리뷰 하나를 둔다.
- 리뷰어에게는 산출물과 요구사항(이 명세·PDR-0023·issue 인수 기준)만 준다. 결론이나 "통과시켜 달라"는 말은 주지 않고 "왜 틀렸는지 찾아라"로
  맡긴다.
- 고친 결과는 처음 리뷰어가 아니라 새 리뷰어가 다시 본다.
- 화면이 바뀌는 단계(2·3·4)는 시안과 실기동 스크린샷의 대조를 리뷰 범위에 넣는다.

## 7. 사장님 확인

1. **이미 넣은 공고 상세에서 eaT 금액 칸이 어떻게 보이나요?** 넣은 금액으로 차 있는지, 잠기는지 알아야 합니다. 추천: 다음에 넣은 공고 하나를
   열 때 화면 캡처 한 장만 주세요. 그 전까지 `내 값` 줄(순서 4)은 만들지 않고, 넣은 공고에서는 `복사`만 둡니다. 저희는 eaT에 접속해 보지
   않습니다.
2. **eaT 이용약관에 화면 내용 읽기를 막는 조항이 있나요?** #227부터 열려 있던 질문입니다. 이번 버전은 읽는 값이 늘지 않지만, 공개 전에 한
   번 보셔야 합니다. 추천: 약관 페이지 주소나 캡처를 주시면 저희가 읽고 정리합니다.

(앞 판의 "끝난 공고 상세에서 사업자번호가 보이나요"는 2026-12-06 실측으로 답이 있어 뺐고, 구현 3의 첫 시험으로 확인한다(§2). "#565 본문의
'입력 금지'와 ADR 0077" 질문은 바꿀 것이 없어 뺐다. 이 기획은 0077의 누를 때 한 칸 채우기를 그대로 둔다.)
