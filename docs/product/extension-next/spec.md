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

| 상태 | 언제 | 패널(위에서 아래) | 새 요청 |
|---|---|---|---|
| `value`(바뀜) | 열린 공고, 값 있음 | 업체 → eatbid 값 → 넣기·복사 → [내 값 줄] → **이 학교 지난 낙찰** | 장부 1회(학교마다 캐시) |
| `no-value`(바뀜) | 열린 공고, 이용권 있음·값 없음(`not-computed`) | 업체 → `아직 계산 전이에요` → **이 학교 지난 낙찰** | 장부 1회 |
| `no-value` `outside-pass` | 이용권 없음 | 지금 그대로(`이용권 없음`). 분석 판 없음 | 없음 |
| `closed` **새** | 마감·개찰된 공고, 장부에 결과 있음 | 업체 → **개찰 결과**(낙찰 업체·낙찰 값·참여 N곳 / 내 값 / eatbid 값) → `사이트에서 보기` | 장부 1회 |
| `closed-waiting` **새** | 마감됐고 장부에 아직 결과 없음 | 업체 → `마감 지남` | 장부 1회 |
| `not-detail` | eaT 목록 화면 | 지금 그대로(`eaT 공고 상세를 열어 주세요`) | 없음 |

- 분석 판은 값 응답이 `이용권 없음`(지금 `outside-pass`, ADR 0089의 이용권 밖)이 아닐 때만 그린다. 확장이 이용권을 따로 판정하지
  않고 값 응답의 판정을 그대로 따른다. 장부 operation 자체는 이용권을 묻지 않으므로(`PrincipalGuard`) 이 순서가 문이다. 사이트 학교 화면이
  이용권 없는 계정에 닫히는 규칙(state-words §3.1 "`내 계정`만 열린다")과 같은 뜻이다.
- 장부가 빈 배열이면(워크스페이스에 원본 업체와 이어진 사업장이 없음, `get-auction-ledger.ts:184-187`) 판을 그리지 않는다. 빈 판이나 "자료
  없음" 표지를 두지 않는다.
- 같은 하한율의 지난 낙찰이 0건이면 판 대신 칸 상태 `school.first-auction`(`이 학교 첫 공고예요`, state-words §3.1에 이미 있음)을 한 줄로
  둔다.

## 3. 화면 명세

글자 단과 토큰은 지금 패널(`src/panel/panel.css`, #240 토큰)을 그대로 쓴다. 글자 단은 14·17·24·32px 넷이고 단추는 48px다. 초록은 쓰지
않는다.

### 3.1 이 학교 지난 낙찰 판

```
┌ 이 학교 지난 낙찰                 사이트에서 보기 ↗ ┐   14px 700 ink-2 / 오른쪽 글 단추 14px
│ 하한율 90% · 최근 1년 20건                          │   17px ink-2, 숫자 tabular
│ 11-21   가나축산                      89.218%       │   줄 높이 44px, 날짜 14px ink-3, 상호 17px(말줄임), 값 17px 700
│ 10-30   다라식품                      89.904%       │
│ 10-02   가나축산                      89.377%       │
└──────────────────────────────────────────────────┘
```

- 줄 집합: `getOrganizationAuctionLedger?include=winner`의 `rows`를 `auctionId`로 묶고(사업장 수만큼 겹침), 이 공고의 `floorRate`와 같은
  줄만 두고, `outcome.state = awarded`만 남겨 개찰일 최근순으로 셋을 자른다. 건수(`20건`)는 자르기 전 같은 하한율·낙찰 줄 수다.
- `최근 1년`은 장부 창(서버가 정한 지난 12달)이다. 창이 바뀌면 이 말도 장부 창을 따른다. #564가 근거 표시 꼴을 정하면 그 꼴을 따른다.
- 값은 `outcome.winning.rate`(기초금액 대비 %, 소수 셋째 자리). 사정률을 섞지 않는다.
- 낙찰 업체 상호: `winner.name`. `winner`가 null(같은 값 여럿)이면 상호 자리에 `—`를 둔다. 업체 상세(#554)가 생기고 장부가 업체 id를
  주면 상호가 링크가 된다(§4.3).
- `사이트에서 보기`: 사이트 학교 화면 `/organizations/{organizationId}?firm={businessId}`를 새 탭으로 연다(`firm`은 학교 화면이 쓰는
  등록 사업장 id, `routing/school.ts`).
- 줄은 누를 수 없다. 패널 안에서 줄을 누르게 하면 360px 폭에서 누름 영역과 말줄임이 다툰다. 공고별 자세히는 학교 화면이 맡는다.

### 3.2 개찰 결과 판

```
┌ 개찰 결과                         사이트에서 보기 ↗ ┐
│ 낙찰 값  89.218%                                    │   32px 800(판의 주 숫자)
│ 가나축산 · 참여 14곳                                 │   17px ink-2
│ ───────────────────────────────────────────────── │
│ 내 값        89.104%                                │   17px 700
│ eatbid 값    89.217%                                │   17px 700
└──────────────────────────────────────────────────┘
```

- 원천: 같은 장부의 이 공고 한 줄(`auctionId`가 같은 줄). `own`과 `eatbid`가 내 값과 eatbid 값이다. 둘 중 없는 것은 줄을 그리지 않는다.
  안 넣었으면 `내 값` 줄이 없다. "안 넣음"이라는 표지를 두지 않는다.
- 유찰(`outcome.state = failed`)이면 주 숫자 자리에 `유찰`을 둔다. `undetermined`면 `closed-waiting`과 같게 `마감 지남`만 둔다.
- `사이트에서 보기`: 사이트 공고 상세 `/auctions/{auctionId}`.
- 장부는 개찰된 공고만 싣는다. 마감됐지만 개찰 전인 공고는 `closed-waiting`이다.

### 3.3 내 값 줄(이미 넣은 열린 공고)

값 판 아래, 넣기·복사 단추 위에 둔다. 넣은 뒤 대조 줄(#271의 `.cmp`)과 같은 꼴이다.

```
내 값   89.104%   3,530,050원
eatbid 값과 다르게 넣음
```

- 원천: 페이지 쪽이 이미 읽는 `ds_eftInfo.EFT_ALL_AMT`(#272). %는 eaT 표시와 같은 셈(`judge/eat-amount.ts`).
- 넣은 공고에서 `금액 칸에 넣기` 단추를 보일지는 §7 확인 1 뒤에 정한다. 그 전에는 지금처럼 ADR 0077 조건 5로만 켠다.

### 3.4 목록·그 밖

목록 화면, eaT 아닌 탭, 로그인 안 됨, 등록 안 됨은 지금 그대로다.

## 4. 계약 초안

AGENTS 19에 따라 모두 `packages/contracts` operation이 소유한다. 응답 key 추가는 옛 확장·옛 server가 섞여도 깨지지 않게 opt-in
`include`로만 한다(`docs/architecture/time-and-value-contracts.md` 응답 호환 절).

### 4.1 `getMyBusinessBidValue`의 `include`를 넓힌다

지금: `include: z.literal("business-value").optional()`.

초안: 쉼표로 여럿을 받는 배열 preprocess(선례 `bid-board.operations.ts`의 include)로 바꾸고 값을 셋으로 둔다.

| include 값 | 응답에 더하는 것 |
|---|---|
| `business-value` | 지금 그대로(`valued` state) |
| `organization` | `auction.organizationId`(양의 정수 문자열). 서버의 `OpenAuctionRecord.organization.organizationId`를 그대로 낸다 |
| `closed` | 열린 공고에서 못 찾았을 때, 마감 시각이 지난 12달 안인 공고에서 공고번호 완전 일치 하나를 찾아 새 state `closed`로 낸다 |

```ts
// business-bid-value.response.ts 초안 — 같은 family 안의 pick·safeExtend만 쓴다(AGENTS 16)
const businessBidValueAuctionWithOrganizationSchema = businessBidValueAuctionSchema.safeExtend({
  organizationId: positiveBigintTextSchema.optional(), // include=organization일 때만
});
// state 갈래 하나 더(include=closed일 때만 나온다)
z.strictObject({ state: z.literal("closed"), auction: businessBidValueAuctionWithOrganizationSchema })
```

- `closed` state는 값을 싣지 않는다. 끝난 공고의 값은 장부의 `eatbid`가 이미 갖고 있다(표시 장부에서 온 값).
- 찾기 규칙은 지금 `open-auction-by-bid-number.ts`와 같다. 완전 일치가 정확히 하나일 때만 인정하고, 아니면 `auction-not-found`다.
- 인가는 지금과 같다(세션·등록 소유). `closed` 공고에는 시장 자리 배정을 묻지 않는다. 값이 없으니 배정이 드러나지 않는다.
- 이 조회는 값 표시 장부에 쓰지 않는다(값을 보이지 않으므로).

`include=organization`은 Server를 먼저 배포한 뒤에야 확장이 보낸다. 요청 query도 strict라서, 옛 server에 새 값을 보내면 400이 나기 때문이다. 확장은
호환 operation(`getExtensionCompatibility`)으로 server 판을 확인하고 보낸다.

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

- judge 단위: 장부 줄 묶기(사업장 겹침)·하한율 거르기·셋 자르기·건수, `winner` null, 0건 → `school.first-auction`, 유찰·미정.
- 상태 순서: 이용권 없음이면 장부 요청이 나가지 않는다. `closed`이면 값 요청 뒤 장부 요청만 나간다.
- 장부: 새 판을 그려도 값 표시 장부 POST가 늘지 않는다(가짜 Server가 센다).
- e2e(가짜 eaT·가짜 Server): 연습 화면에 `phase=closed|opened`, `submitted`(이미 있음) 조합을 더하고, 가짜 Server에 장부 고정 응답을
  계약 schema로 확인해 둔다. 1366×768 + 400px 패널, 그리고 360px 패널에서 값·넣기·지난 낙찰 3줄이 첫 화면에 들어가는지 찍는다.
- 금지 검사·밖으로 나간 요청 0건 검사는 그대로 돈다.

## 6. 구현 순서(구현 issue 단위)

| 순서 | issue 초안 | 소유 경로 | 앞선 것 |
|---|---|---|---|
| 1 | 값 조회 `include=organization·closed`(계약·server·시험) | `packages/contracts/src/api/v1/me/business-bid-value.*`, `apps/server/src/modules/procurement/**/business-bid-value*`, `open-auction-by-bid-number*` | 없음 |
| 2 | 확장 끝난 공고 상태(`closed`·`closed-waiting`) + 개찰 결과 판 + state-words·ui-words | `apps/extension/src/{judge,panel,background}`, `docs/product/state-words.md`, `docs/product/ui-words.md` | 1 배포 |
| 3 | 확장 이 학교 지난 낙찰 판 + 사이트 열기 넓히기 | 같은 확장 경로 | 2(같은 파일이라 이어서) |
| 4 | 확장 내 값 줄 | 같은 확장 경로 | 3, §7 확인 1 |
| 5 | 낙찰 업체 상호 링크 | 확장 + 장부 계약 `include=winner-id` | #554 업체 상세 |

2를 먼저 하는 까닭: 끝난 공고에서 `아직 계산 전이에요`가 뜨는 것은 지금 있는 잘못이다. 새 기능보다 먼저 바로잡는다.
2~4는 같은 확장 파일을 고치므로 한 사람이 차례로 한다(AGENTS 20).

## 7. 사장님 확인

1. **이미 넣은 공고 상세에서 eaT 금액 칸이 어떻게 보이나요?** 넣은 금액으로 차 있는지, 잠기는지 알아야 합니다. 추천: 다음에 넣은 공고 하나를
   열 때 화면 캡처 한 장만 주세요. 그 전까지 `내 값` 줄(순서 4)은 만들지 않습니다. 저희는 eaT에 접속해 보지 않습니다.
2. **eaT 이용약관에 화면 내용 읽기를 막는 조항이 있나요?** #227부터 열려 있던 질문입니다. 이번 버전은 읽는 값이 늘지 않지만, 공개 전에 한
   번 보셔야 합니다. 추천: 약관 페이지 주소나 캡처를 주시면 저희가 읽고 정리합니다.
3. **issue #565 본문은 "입력 금지"이고 ADR 0077(Accepted)은 누를 때 금액 칸 한 칸 채우기를 허용합니다.** 이번 기획은 쓰기를 늘리지도
   줄이지도 않고 0077을 그대로 둡니다. 추천: 그대로 둔다. 채우기를 거두려면 0077을 대체하는 새 ADR이 필요합니다.
