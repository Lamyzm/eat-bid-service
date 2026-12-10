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
공고 상세 상태(`value`·`no-value`·`closed`·`closed-waiting`과 그 이용권 없음)의 머리는 업체 이름, 그 아래 `학교 이름 · 공고번호` 한
줄이다(§3.0). 이 상태들은 응답에 `auction`이 있어 줄을 그릴 수 있다. 목록 화면(`not-detail`)은 지금처럼 머리 없이 안내 한 줄이다.

| 상태 | 언제 | 패널(위에서 아래) | 새 요청 |
|---|---|---|---|
| `value`(바뀜) | 열린 공고, 값 있음 | 머리 → eatbid 값 → [내 값 줄] → 넣기·복사 → **이 학교 지난 낙찰**(접힘) | 장부 1회(학교마다 캐시) |
| `no-value`(바뀜) | 열린 공고, `access=granted`, 값 없음(`not-computed`) | 머리 → `아직 계산 전이에요` → **이 학교 지난 낙찰**(접힘) | 장부 1회 |
| `no-value` 이용권 없음 | 열린 공고, `access=withheld` | 지금 그대로(`이용권 없음`). 분석 판 없음 | 없음 |
| `closed` **새** | 끝난 공고, `access=granted`, 장부에 그 공고 결과 있음 | 머리 → **개찰 결과**(내 결과 문장 / 내 값 / 낙찰 값·낙찰 업체·참여 N곳) | 장부 1회 |
| `closed-waiting` **새** | 끝난 공고, `access=granted`, 장부에 아직 결과 없음(개찰 전·`undetermined`) | 머리 → `개찰 결과가 아직 없어요` | 장부 1회 |
| `closed` 이용권 없음 | 끝난 공고, `access=withheld` | 머리 → `이용권 없음`(열린 공고와 같은 판, state-words `value.pass-waiting` 꼴) | 없음 |
| `not-detail` | eaT 목록 화면 | `eaT 공고 상세를 열어 주세요`(state-words `eat.open-detail`. 지금 `render.ts`의 `공고 상세 아님`은 구현 2에서 이 말로 맞춘다) | 없음 |

- **이용권 판정은 서버가 모든 갈래에 싣는다.** §4.1의 `access`(`granted`·`withheld`)가 열린 공고·끝난 공고 응답 모두에 붙는다. 확장은
  분석 판(장부 요청)을 이 판정 하나로 연다. 값 없음 까닭(`not-computed`·`outside-pass`)으로 짐작하지 않는다. 기초금액이 없으면 서버가
  이용권을 묻기 전에 `not-computed`를 내기 때문이다(`decide-business-value.ts`). 장부 operation 자체는 이용권을 묻지 않으므로
  (`PrincipalGuard`) 이 판정이 확장 쪽 분석 판의 문이다. 서버에서 막는 일은 별도 issue다(PDR-0023 결정 8). 이용권 원천은 ADR 0089다.
- 장부 줄은 사업장 수만큼 겹친다. 개찰 결과는 **패널이 맞춘 사업장(`businessId`)의 줄**만 쓴다. 지난 낙찰 판은 `auctionId`로 묶어 공고
  하나에 한 줄로 센다(낙찰 값·낙찰 업체는 사업장과 상관없이 같다). `내 사업장` 표지는 묶인 줄 중 하나라도 `own.won`이면 붙는다.
- 장부가 빈 배열이거나(워크스페이스에 원본 업체와 이어진 사업장이 없음, `get-auction-ledger.ts`) 맞춘 사업장의 줄이 없으면 분석 판을
  그리지 않는다. 끝난 공고에서는 `개찰 결과가 아직 없어요`만 남는다. 빈 판이나 "자료 없음" 표지를 두지 않는다.
- 같은 하한율의 지난 낙찰이 0건이면 지난 낙찰 판을 그리지 않는다. `이 학교 첫 공고예요`는 쓰지 않는다(다른 하한율이나 12달 전 공고가 있을
  수 있어 거짓말이 된다). 이 공고의 `floorRate`를 모르면(null) 판을 그리지 않는다.
- 끝난 공고를 찾는 창은 **마감 12달**이다(§4.1). 우리가 수집하지 못한 끝난 공고는 서버가 `auction-not-found`를 내고, 확장은 지금처럼
  `아직 계산 전이에요`를 보인다. 이 빈틈은 수집이 따라잡으면 닫힌다.
- 끝난 공고 상세에서 eaT가 사업자번호(`ds_brNo`)와 공고번호를 주는지는 실측하지 못했다(§7 확인 2). 주지 않으면 지금처럼 `checking`·`not-detail`
  쪽으로 떨어지고 `closed` 상태는 그려지지 않는다. 구현 2는 이 확인 뒤에 시작한다.

## 3. 화면 명세

글자 단과 토큰은 지금 패널(`src/panel/panel.css`, #240 토큰)을 그대로 쓴다. 글자 단은 14·17·24·32px 넷이고 단추는 48px다. 초록은 쓰지
않는다. 숫자는 모두 `tabular-nums`, 상호는 한 줄 말줄임, 넣기 단추는 지금처럼 상호만 줄이고 `금액 칸에 넣기`는 줄이지 않는다(`.bn`·`.bl`).
`사이트에서 보기`와 줄 링크는 새 탭이고 화살표는 `aria-hidden` 그림이다.

### 3.0 머리 줄

```
가나푸드                                   24px 800
가나초등학교 · E261204-706627-0            14px ink-2, 한 줄 말줄임(학교 이름 쪽을 줄인다)
```

- 원천: 값 응답의 `auction.organizationLabel`·`auction.displayBidNo`. 응답 전(`checking`)에는 줄을 두지 않는다.
- 까닭: 탭을 바꾸거나 eaT 화면이 늦게 바뀔 때 앞 공고의 패널이 남아 있으면 사장님이 알아챌 길이 없다(PDR-0023 결정 2).

### 3.1 이 학교 지난 낙찰 판

접힘(기본):

```
┌ 이 학교 지난 낙찰 · 최근 12달 20건                ▾ ┐   누름 줄 전체 44px, 14px 700 ink-2, 건수 tabular
└──────────────────────────────────────────────────┘
```

펼침:

```
┌ 이 학교 지난 낙찰 · 최근 12달 20건                ▴ ┐
│ 하한율 90%                         사이트에서 보기 ↗ │   14px ink-2 / 오른쪽 링크 14px, 누름 높이 44px
│ 11-21   가나축산                      89.218%  ↗    │   줄 전체가 링크, 높이 44px, 날짜 14px ink-3, 상호 17px(말줄임), 낙찰 값 17px 700
│ 10-30   다라식품  내 사업장           89.904%  ↗    │   `내 사업장` 14px 700 ink-2 표지
│ 10-02   가나축산                      88.977%  ↗    │
└──────────────────────────────────────────────────┘
```

- 접고 펼치기는 `<details>`/`<summary>`(또는 `aria-expanded` 단추)다. 펼친 상태는 패널이 열려 있는 동안 학교마다 기억하고, 새로 연 패널은
  접힌 채로 시작한다.
- 줄 집합: `getOrganizationAuctionLedger?include=winner`의 `rows`를 `auctionId`로 묶고, 이 공고의 `floorRate`와 같고
  `outcome.state = awarded`이며 `outcome.winning`이 있는 줄만 남겨 개찰일 최근순으로 셋을 자른다. 건수(`20건`)는 자르기 전 그 줄 수다.
  `winning`이 null인 낙찰 줄은 세지도 그리지도 않는다.
- 숫자 범위(최저~최고)·평균은 두지 않는다. 이 판은 비교 집단(PDR-0007: 하한율·낙찰방식·명단 범위)이 아니라 그 학교 최근 결과 몇 줄이다.
- `최근 12달`은 장부 창이다(개찰 KST 달 12개, 이번 달 포함). 창이 바뀌면 이 말도 장부 창을 따른다. #564가 근거 표시 꼴을 정하면 그 꼴을
  따른다.
- 날짜는 `MM-DD`. 이번 해가 아닌 줄은 `YY-MM-DD`로 쓴다(창이 이번 달 포함 12달이라 1~11월에만 생긴다).
- 값은 `outcome.winning.rate`(기초금액 대비 %, 소수 셋째 자리). 사정률을 섞지 않는다.
- 낙찰 업체 상호: `winner.name`. `winner`가 null(같은 값 여럿)이면 상호 자리에 `—`를 둔다. 업체 상세(#554)가 생기고 장부가 업체 id를
  주면 상호가 그 링크가 된다(§4.3). 그 전에는 줄 링크가 공고 상세로 간다.
- 줄 링크: 사이트 공고 상세 `/auctions/{auctionId}`. 접근성 이름은 `날짜 상호 낙찰 값`을 잇는다.
- `사이트에서 보기`: 사이트 학교 화면 `/organizations/{organizationId}?firm={businessId}`(`firm`은 학교 화면이 쓰는 등록 사업장 id).
  접근성 이름에 판 제목을 잇는다(`aria-describedby`). 같은 글의 링크가 판마다 다른 곳으로 가기 때문이다.

### 3.2 개찰 결과 판

```
┌ 개찰 결과                         사이트에서 보기 ↗ ┐
│ 낙찰 못 함                                          │   24px 800(판의 주 문장)
│ 내 값          89.341%                              │   줄 높이 44px, 17px 700
│ ───────────────────────────────────────────────── │
│ 낙찰 값        89.218%                              │   17px 700
│ 가나축산 · 참여 14곳                                 │   17px ink-2
└──────────────────────────────────────────────────┘
```

- 주 문장은 맞춘 사업장 줄에서 정한다. 위에서부터 먼저 맞는 것 하나다.

  | 조건 | 문장 |
  |---|---|
  | `outcome.state = failed` | `유찰` |
  | `own.value`가 null | 문장 없음(판은 낙찰 값부터) |
  | `own.belowFloor` | `하한미달` |
  | `own.won` | `낙찰` |
  | 그 밖 | `낙찰 못 함` |

  `낙찰`도 같은 ink다. 초록·빨강을 쓰지 않는다. 문장 뒤에 까닭이나 위로를 붙이지 않는다.
- `내 값`: `own.value`(기초금액 대비 %). null이면 줄이 없다. "안 넣음"이라는 표지를 두지 않는다.
- 낙찰 값·낙찰 업체·참여 수(`bidderCount`): 장부의 이 공고. `winner`가 null이면 상호 자리에 `—`, `bidderCount`가 null이면 `· 참여 N곳`을 뺀다.
  유찰이면 낙찰 값 줄을 그리지 않고, 둘째 줄은 `참여 N곳`만 남긴다(`bidderCount`가 null이면 그 줄도 없다).
- 예시 숫자의 짝: 하한미달이 아닌데 `낙찰 못 함`이면 내 값은 낙찰 값보다 높다(낙찰은 하한 위 최저). 시안·시험 고정값도 이 짝을 지킨다.
- **eatbid 값 줄은 두지 않는다.** 장부의 `eatbid`는 개찰 달 전에 미리 계산한 학습 값이라 계산식·집 안 조율 값을 받은 사업장에서는 패널에
  뜬 값과 다르다. 값 표시 장부(ADR 0068)에 등록 사업장 id·자리 순번·화면 열이 생기면 다시 본다(PDR-0023 결정 4).
- `undetermined`면 `closed-waiting`(`개찰 결과가 아직 없어요`)이다.
- `사이트에서 보기`: 사이트 공고 상세 `/auctions/{auctionId}`.

### 3.3 내 값 줄(이미 넣은 열린 공고)

값 판 안, 값 아래에 둔다. 넣은 뒤 대조 줄(#271의 `.cmp`)과 같은 꼴이다.

```
내 값   89.104%   3,528,518원
eatbid 값과 다르게 넣음
```

(예시는 기초금액 3,960,000원. 89.217%는 3,532,993원이다. 실제 셈과 끝수 처리는 `judge/eat-amount.ts`를 따른다.)

- 원천: 페이지 쪽이 이미 읽는 `ds_eftInfo.EFT_ALL_AMT`(#272). %는 eaT 표시와 같은 셈(`judge/eat-amount.ts`).
- 비교 대상은 **지금 패널에 뜬 eatbid 값**이다(#271과 같다). 같으면 `eatbid 값과 같게 넣음`, 다르면 `eatbid 값과 다르게 넣음`.
- 이 상태에서는 §7 확인 1 전까지 `복사`만 둔다. 넣기 단추는 eaT 금액 칸이 넣은 뒤 어떻게 보이는지 확인한 뒤 정한다.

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
| `access` | 모든 갈래(`auction-not-found`·`business-not-enabled` 빼고)의 `access`(`granted`·`withheld`). 계정 이용권 판정(ADR 0089)이며 값 없음 까닭과 따로 낸다 |
| `closed` | 열린 공고에서 못 찾았을 때 **마감 KST 달 12개(이번 달 포함)** 창의 끝난 공고에서 공고번호 완전 일치 하나를 찾아 새 state `closed`로 낸다 |

```ts
// business-bid-value.response.ts 초안 — 같은 family 안의 safeExtend만 쓴다(AGENTS 16)
// 공용 머리 자체를 넓혀 모든 갈래가 organizationId를 실을 수 있게 한다(include=organization일 때만 채움).
export const businessBidValueAuctionSchema = bidBoardRowSchema.pick({ /* 지금 다섯 */ })
  .safeExtend({ organizationId: positiveBigintTextSchema.optional() });
const accessSchema = z.enum(["granted", "withheld"]);   // include=access일 때만 각 갈래에 optional로 실린다
// state 갈래 하나 더(include=closed일 때만 나온다)
z.strictObject({
  state: z.literal("closed"),
  auction: businessBidValueAuctionSchema,
  access: accessSchema.optional(),
})
```

- `closed` 찾기는 **새 함수**로 둔다. 지금 `open-auction-by-bid-number.ts`의 `findOpenAuctionByBidNo`는 eaT 관측 남기기(#272)와 함께 쓰므로
  고치지 않는다. 고치면 끝난 공고에도 관측이 붙는다. 완전 일치가 정확히 하나일 때만 인정하고, 아니면 `auction-not-found`다.
- 창을 마감 기준으로 두는 까닭: 장부는 개찰 달 기준이지만 확장은 공고번호로 찾는다. 마감과 개찰 사이에 있는 공고(개찰 전)도 `closed`로
  찾아 `closed-waiting`을 그려야 한다. 우리가 수집하지 못한 공고는 찾지 못하고 `auction-not-found`로 남는다(§2).
- `closed` 갈래는 값을 싣지 않는다. 값 표시 장부는 읽지도 쓰지도 않는다. eatbid 값 비교는 그 장부에 사업장·화면 열이 생긴 뒤다.
- 인가는 지금과 같다(세션·등록 소유).
- 이미 계획된 `include=reason`(값 없음 까닭 세분)과 같은 배열에 들어간다. 이 초안은 그 값을 막지 않는다.

배포 순서: Server를 먼저 배포한다. 요청 query도 strict라서 옛 server에 새 include를 보내면 400이 난다. 호환 operation(`getExtensionCompatibility`)은
판정 하나만 주므로 server 판을 알 수 없다. 그래서 확장은 새 include로 보내고 **400이면 옛 include(`business-value`)로 한 번 다시 묻고**
지금 상태로 그린다(분석 판 없음).

### 4.2 장부는 그대로 쓴다

`getOrganizationAuctionLedger?include=winner`(`PrincipalGuard`, 지난 12달, 개찰된 공고만). 새 operation을 만들지 않는다.

- 확장 `background/server-client.ts`와 `panel-requests.ts`의 union에 `organization-ledger` 요청을 더한다. `judge/server-facts.ts`가 계약
  schema로 확인해 `LedgerFact`(`answered`·`signed-out`·`forbidden`·`unavailable`)로 바꾼다.
- 패널은 `organizationId`마다 한 번만 부르고 패널이 열려 있는 동안 기억한다. 공고를 옮겨도 같은 학교면 다시 부르지 않는다.

### 4.3 업체 상세 링크(#554 뒤)

장부의 `winner`는 지금 이름뿐이다. #554가 업체 상세 주소를 정하면 `include=winner-id`처럼 opt-in으로 `winner.supplierPartyId`를 더하고,
그때 상호를 링크로 만든다. 주소와 id 공개 범위는 #554가 정한다. 이 기획은 링크 자리만 예약한다.

### 4.4 사이트 주소 열기

`panel-requests.ts`의 사이트 열기는 지금 `login | setup | home` 셋이다. `school`(organizationId, businessId)과 `auction`(auctionId)을
더한다. 주소는 지금 `sitePageUrl`처럼 확장이 사이트 origin 위에 만든다. Next 화면 URL의 소유는 `app/` file-system이므로, 웹의
`routing/school.ts`·공고 상세 경로가 바뀌면 확장 e2e의 주소 단언이 깨지게 시험을 둔다.

## 5. 시험

- judge 단위: 장부 줄 묶기(사업장 겹침)·맞춘 사업장 줄 고르기·하한율 거르기·`winning` null 빼기·셋 자르기·건수, `winner` null → `—`,
  `내 사업장` 표지(다른 사업장 `own.won`), 0건·`floorRate` null → 판 없음, 해 넘긴 날짜.
- 개찰 결과 주 문장 표(§3.2): 유찰·안 넣음·하한미달·낙찰·낙찰 못 함 다섯, `bidderCount` null.
- 상태 순서: `access=withheld`면 장부 요청이 나가지 않는다. 기초금액 없는 `not-computed`에서도 `access`로만 판을 연다. `closed`이면 값 요청 뒤
  장부 요청만 나간다. 옛 server의 400이면 옛 include로 한 번 더 묻고 분석 판을 그리지 않는다.
- 머리 줄: 공고를 옮기면 학교·공고번호 줄이 새 응답으로 바뀌고, 응답 전에는 앞 공고의 줄이 남지 않는다.
- 접힘: 새 패널은 접힌 채, 같은 학교 안에서는 펼침이 유지된다.
- 장부: 새 판을 그려도 값 표시 장부 POST가 늘지 않는다(가짜 Server가 센다).
- e2e(가짜 eaT·가짜 Server): 연습 화면에 `phase=closed|opened`, `submitted`(이미 있음) 조합을 더하고, 가짜 Server에 장부 고정 응답을
  계약 schema로 확인해 둔다. 1366×768 + 400px 패널, 그리고 360px 패널에서 머리·값·넣기·접힌 지난 낙찰 줄이 첫 화면에 들어가는지 찍는다.
- 금지 검사·밖으로 나간 요청 0건 검사는 그대로 돈다.

## 6. 구현 순서(구현 issue 단위)

| 순서 | issue 초안 | 소유 경로 | 앞선 것 |
|---|---|---|---|
| 1 | 값 조회 `include=organization·access·closed`(계약·server·시험, 끝난 공고 찾기는 새 함수) | `packages/contracts/src/api/v1/me/business-bid-value.*`, `apps/server/src/modules/procurement/**/business-bid-value*`, 새 `closed-auction-by-bid-number*` | 없음 |
| 2 | 확장 머리 줄(학교·공고번호) + 끝난 공고 상태(`closed`·`closed-waiting`) + 개찰 결과 판 + state-words(`eat.closed-waiting`, §3.2 `auction.not-collected`의 확장 연결)·ui-words | `apps/extension/src/{judge,panel,background}`, `docs/product/state-words.md`, `docs/product/ui-words.md` | 1 배포, §7 확인 2 |
| 3 | 확장 이 학교 지난 낙찰 판(접힘·줄 링크·`내 사업장`) + 사이트 열기 넓히기 | 같은 확장 경로 | 2(같은 파일이라 이어서) |
| 4 | 확장 내 값 줄 | 같은 확장 경로 | 3, §7 확인 1 |
| 5 | 낙찰 업체 상호 링크 | 확장 + 장부 계약 `include=winner-id` | #554 업체 상세 |

2를 먼저 하는 까닭: 끝난 공고에서 `아직 계산 전이에요`가 뜨는 것은 지금 있는 잘못이다. 새 기능보다 먼저 바로잡는다. 머리 줄은 엉뚱한
공고에 넣는 사고를 막으므로 같은 단계에 넣는다.
2~4는 같은 확장 파일을 고치므로 한 사람이 차례로 한다(AGENTS 20).

**역할 분리(2026-12-10 사장님 지시).** 단계마다 구현자와 리뷰어는 다른 세션이다.
- 리뷰어는 그 구현에 손대지 않은 세션이다. 반증 리뷰 하나와 사장님 실사용 관점 리뷰 하나를 둔다.
- 리뷰어에게는 산출물과 요구사항(이 명세·PDR-0023·issue 인수 기준)만 준다. 결론이나 "통과시켜 달라"는 말은 주지 않고 "왜 틀렸는지 찾아라"로
  맡긴다.
- 고친 결과는 처음 리뷰어가 아니라 새 리뷰어가 다시 본다.
- 화면이 바뀌는 단계(2·3·4)는 시안과 실기동 스크린샷의 대조를 리뷰 범위에 넣는다.

## 7. 사장님 확인

1. **이미 넣은 공고 상세에서 eaT 금액 칸이 어떻게 보이나요?** 넣은 금액으로 차 있는지, 잠기는지 알아야 합니다. 추천: 다음에 넣은 공고 하나를
   열 때 화면 캡처 한 장만 주세요. 그 전까지 `내 값` 줄(순서 4)은 만들지 않고, 넣은 공고에서는 `복사`만 둡니다. 저희는 eaT에 접속해 보지 않습니다.
2. **eaT에서 개찰·낙찰된 공고 상세를 열면 무엇이 보이나요?** 끝난 공고에서도 eaT가 사업자번호와 공고번호를 화면 데이터에 주는지 알아야
   개찰 결과 판을 만들 수 있습니다. 추천: 1번과 같은 날, 개찰된 공고 하나를 열었을 때 확장 패널이 무엇을 보이는지 캡처 한 장 주세요(지금
   확장 그대로 둔 채). 그 전까지 구현 2는 시작하지 않습니다.
3. **eaT 이용약관에 화면 내용 읽기를 막는 조항이 있나요?** #227부터 열려 있던 질문입니다. 이번 버전은 읽는 값이 늘지 않지만, 공개 전에 한
   번 보셔야 합니다. 추천: 약관 페이지 주소나 캡처를 주시면 저희가 읽고 정리합니다.
4. **issue #565 본문은 "입력 금지"이고 ADR 0077(Accepted)은 누를 때 금액 칸 한 칸 채우기를 허용합니다.** 이번 기획은 쓰기를 늘리지도
   줄이지도 않고 0077을 그대로 둡니다. 추천: 그대로 둔다. 채우기를 거두려면 0077을 대체하는 새 ADR이 필요합니다.
