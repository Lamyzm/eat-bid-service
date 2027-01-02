# apps/extension

eaT 화면 옆 크롬 사이드 패널에 eatbid 값을 띄우는 브라우저 확장이다. 네 번째 배포 단위이며(ADR 0078),
금액 칸 채우기의 범위는 ADR 0077이 정한다.

## 칸 넷과 의존 방향

화면·어댑터·백그라운드 → 판단. 백그라운드는 계약도 쓴다(ADR 0078 결정 3, ADR 0143 결정 6).

| 칸 | 맡는 일 | import할 수 있는 칸 |
| --- | --- | --- |
| `src/eat-adapter` | eaT 화면·응답을 아는 유일한 곳 | `judge` |
| `src/judge` | 순수 규칙 | 없음 |
| `src/panel` | 사이드 패널 화면 | `judge` |
| `src/background` | 우리 Server와의 통신·로그인 상태, 사이트가 거는 말과 eaT 탭 고르기 | `judge` |

`src/entrypoints`는 WXT 진입점이다. 각 진입점은 자기 칸 하나만 부른다(`background.ts` → `background`,
`sidepanel/` → `panel`, content script → `eat-adapter`). 이 방향은 `pnpm architecture:check`의
`extension-boundaries` 검사가 지킨다.

## 패널이 값을 띄우는 길(#270)

1. eaT 탭의 content script(`eat-adapter`)가 지금 앞에 있는 화면, 공고번호-차수, eaT에 로그인한 업체(이름·사업자번호),
   eaT의 넣을 수 있음 판정을 읽는다. 바뀌면 패널에 다시 읽으라고 알린다. 읽기만 하고 eaT에 아무것도 넣지 않는다.
   읽는 곳은 화면 글자가 아니라 eaT 페이지의 Nexacro 값이다(아래 "eaT에서 읽는 곳").
2. 패널(`panel`)이 judge의 순서대로 background에 묻는다: 사이트 세션 → 등록 사업장 목록 → 그 사업장·그 공고의 값.
   앞 단계가 막히면(로그아웃, eaT 로그인 안 함, 등록 안 된 업체, 공고번호 없음) 뒤 요청을 보내지 않는다.
3. 맞추기는 패널이 등록 목록에서 사업자번호 열 자리가 정확히 같은 등록 하나를 고르는 것이다. 값 요청에는 우리 숫자 id만
   싣고 사업자번호는 Server로 보내지 않는다. 다른 업체 정보는 읽지 않는다.
4. 값은 `GET /api/v1/me/businesses/{businessId}/bid-value?bidNo=…`(operation `getMyBusinessBidValue`)가 준다. 지금은 운영자
   계정에만 열려 있고, 학습 맞춤 스위치를 켠 업체·하한 90% 공고에서만 금액이 나온다(ADR 0076). 보인 값은 값 표시 장부에 남는다.

### 로그인

확장은 사이트 로그인을 그대로 쓴다(ADR 0032 §1 안). manifest의 host 권한으로 사이트 origin에 요청하면 브라우저가 그 origin의
세션 쿠키(`HttpOnly`, `SameSite=Lax`)를 싣는다. 확장은 토큰을 저장하지 않고 쿠키를 읽지도 못한다. 사이트에서
로그아웃하면 확장도 로그아웃된다. 패널의 "로그인"·"사이트에서 로그아웃"은 사이트 화면을 열 뿐이다.

로그인은 7일짜리라 확장을 쓰는 동안 확장이 연장한다(#1663). 패널은 로그인을 확인한 뒤 한 번, 계속 열어 두면 하루에 한 번
background에 부탁한다. background는 `GET /api/auth/get-session`의 답이 갱신을 권할 때만 같은 경로로 `POST`를 보낸다. Server는 마지막으로
늘린 지 하루가 지난 세션에만 갱신을 권하고, 읽기 전용 세션(ADR 0151)은 늘리지 않는다. GET의 답에는 세션 토큰도 들어 있지만 갱신을 권하는지만
보고 버린다. 연장이 실패해도 패널은 알리지 않는다. 인증 provider가 확장의 origin을 받는 요청은 이것 하나다(ADR 0032 §9).

사이트 주소는 빌드 때 정한다. 배포 zip은 `https://eatbid.net`이고, 바꾸려면 `EATBID_EXTENSION_SITE_ORIGIN`을 주고 빌드한다.
시험 빌드(`scripts/fake-eat-build.mjs`)만 127.0.0.1의 가짜 eaT 주소를 넣는다. e2e는 사이트도 127.0.0.1의 가짜 Server이고, 체험 계정 시험대는
운영 사이트에 붙인다. 시험대의 산출 폴더는 `.output/chrome-mv3-trial`로 따로 둔다.

### eaT에서 읽는 곳(#280)

2026-12-06 로그인한 진짜 eaT를 조회만 해서 확인했다(사본은 저장소 밖 `F:\eatbid-local\eat-capture\snapshots`).

- 사업자번호는 화면 글자 어디에도 없고, 앱 전역 로그인 정보(`gds_UserInfo`)에도 없다. 공고 상세 화면의 데이터 `ds_brNo`
  첫 행의 `BRNO`에만 있다. 그래서 공고 목록에서는 로그인했어도 등록과 맞출 수 없고 패널은 `공고 상세 아님`이다.
- 머리의 업체 이름 글자는 잘려 있다. 이름은 `ds_brNo.CNPT_NM`, 목록에서는 `gds_UserInfo.CNPT_NM`을 쓴다.
- 공고번호는 상세의 읽기 전용 입력칸 `edt_elctrnBidNo`의 value다.
- 화면은 앞 창 `div_work.url`로 가른다. `EPTM300M02`(내공고현황에서 연 상세)만 금액 칸과 입찰 단추가 있고,
  `EPTM301M02`(전체공고현황에서 연 상세)는 같은 공고를 보여 주지만 넣을 수 없다.
- 넣을 수 있는지는 `ds_eftInfo.BID_ABLE_YN`·`BID_LIMIT_RES`가 말한다. 마감 공고에서도 금액 칸은 켜져 있어 칸이 있다고 넣을
  수 있는 것이 아니다.

이 값들은 페이지 JavaScript에만 있어 격리 world content script로는 읽을 수 없다. 그래서 eaT 페이지 쪽(MAIN world) content
script(`entrypoints/eat-state.content.ts`)가 값만 꺼내 같은 창의 `postMessage`로 격리 쪽에 넘긴다. eaT에 요청을 더 보내지
않는다(상세 조회를 확장이 직접 부르는 안은 eaT host 권한과 eaT 요청 기록을 늘려 고르지 않았다).

이미 넣은 공고의 상세가 어떻게 보이는지와 로그아웃 상태의 머리는 아직 진짜 eaT에서 실측하지 못했다.

## 패널을 여는 길과 첫 설치 안내(#1629, ADR 0155)

패널은 사용자가 누를 때만 열린다. 누르는 곳은 주소창 옆의 확장 단추와 eaT 공고 상세 화면의 `eatbid 열기` 단추 둘이다.

1. `eat-adapter/panel-door.ts`가 이 창에서 패널을 열 수 있는지 background에 묻고, 열 수 있을 때만 `panel-door-view.ts`가 단추를 shadow DOM에 그린다.
   `sidePanel.open()`이 없는 크롬(116 미만)과 팝업 창에는 그리지 않는다. 단추는 공고 상세에서만 보인다(`screenOf`).
2. 누르면 `background/side-panel.ts`가 그 탭이 있는 창에 패널을 연다. 크롬은 누름과 이어진 호출만 받으므로 그 앞에서 아무것도 기다리지 않는다.
3. 패널이 열리면 `panel/panel-presence.ts`가 보고 있는 eaT 탭에 통로를 이어 두고, 단추는 통로가 이어진 동안 숨는다.
4. ×로 숨긴 단추는 그 eaT 화면을 다시 불러오거나 새로 열 때까지 나오지 않는다.

단추의 자리는 공고 상세의 입찰금액 칸, 추첨 번호, 동의 칸, 입찰 단추를 가리지 않는 곳으로 골랐고 `e2e/panel-door.spec.ts`가 창 1366·1920에서 잰다.
사진은 `EATBID_PANEL_DOOR_SHOTS=<폴더>`를 주고 이 시험을 돌리면 남는다. `pnpm --filter @eatbid/extension dev:fake`의 상태 목록에 있는 `eatbid 열기를 눌러 보는 자리`에서
가짜 eaT로 눌러 볼 수 있다.

확장을 처음 설치하면 `background/first-install.ts`가 사이트 `/help#open-panel`을 새 탭으로 한 번 연다(ADR 0096 결정 4). 갱신과 크롬 다시 켜기에서는 열지 않는다.

## 사이트에서 공고 열기(#1437, ADR 0143)

사이트에서 `eaT에서 열기`를 누르면 확장이 eaT에서 그 공고의 상세를 연다. eaT에는 공고별 주소가 없어 확장만 할 수 있는 일이다.

1. 사이트가 `chrome.runtime.sendMessage(확장 id, 말)`로 부탁한다. 받는 말은 둘이고 모양은 `@eatbid/contracts/site-extension`이 정한다.
   - `{ type: 'eatbid:presence' }` → `{ version, can: ['open-notice'] }`
   - `{ type: 'eatbid:open-notice', externalBidId }` → `{ ok: true }` 또는 `{ ok: false, reason }`. `externalBidId`는 공고번호가 아니라 eaT의
     공고 id(`core.auction_attempt.external_bid_id`)다. 까닭은 `bad-request`(어긋난 말), `eat-not-ready`(eaT가 뜨지 않음), `not-shown`(열었지만 그
     공고가 보이지 않음)이다.
2. `background/site-channel.ts`가 보낸 쪽이 사이트인지 보고, `background/notice-tabs.ts`가 쓸 eaT 탭을 고르거나 새 탭을 연다. 탭 주소를 볼 권한이
   없으므로 모든 탭에 물어 우리 content script가 답하는 탭을 eaT 탭으로 본다.
3. 그 탭의 `eat-adapter/open-notice.ts`가 eaT의 창 열기 함수를 한 번 부른다.

| eaT 탭 | 하는 일 |
| --- | --- |
| 없음 | 누른 탭 옆에 새 탭으로 eaT를 열고 준비되면 연다 |
| 있고 상세 창이 비어 있음 | 그 탭을 앞으로 가져와 연다 |
| 같은 공고가 열려 있음 | 그 탭을 앞으로 가져온다. 적어 둔 금액은 그대로다 |
| 다른 공고가 열려 있음 | 그 탭은 그대로 두고 새 탭에서 연다 |
| 로그인 전 | 공개 상세를 열고, 10분 안에 로그인하면 내공고 상세로 한 번 다시 연다 |

`pnpm --filter @eatbid/extension dev:fake`의 상태 목록 맨 위 `eaT에서 열기를 눌러 보는 자리`에서 가짜 eaT로 눌러 볼 수 있다. 가짜 eaT 첫 화면에는
로그인, 목록에서 다른 공고 열기, 공고 화면 닫기 단추가 있다.

## 패널 화면(#1556, PDR-0047)

공고 화면은 위에서부터 공고 머리(학교, 마감까지 남은 시간, 품목·하한율·기초금액), 추천을 적은 색 판, 칸 셋(`넣음 N곳`, `이 학교 지난 낙찰`,
`최근 1년`), 바닥 줄이다. 칸을 펼치면 아래 자리를 그 칸이 다 쓰고, 머리와 색 판은 그대로라 넣기 단추의 자리가 바뀌지 않는다. Esc나 닫기 단추로
접는다. 공고를 열지 않은 화면은 안내 판과 `오늘 넣을 공고` 목록이다.

| 상태 | 색 판 |
| --- | --- |
| 값 | 추천(기초금액 대비 %와 원 금액), 업체 이름이 붙은 `금액 칸에 넣기`, `금액 복사`. 넣기 조건이 안 맞는 화면은 복사만 |
| 넣은 뒤 | 칸이 추천과 같으면 넣기 단추 자리에 `eaT 금액 칸 N원, 추천과 같아요`가 선다. 다르면 넣기 단추를 그대로 두고 그 위 줄에 차이를 말한다 |
| 값 없음 | `계산 전`, `값 없음`(하한율 88%면 그 까닭), `이용권 없음`, `이용권 만료`. 판의 크기는 값이 있을 때와 같다 |
| 이미 넣은 공고 | 넣은 값과 추천. 넣기 단추가 없다. 금액을 읽지 못했으면 `넣음`과 `넣은 금액 모름` |
| 마감 뒤 | 머리에 `명단 나오기 전`. 넣은 기록이 없으면 추천만 보인다 |
| 개찰 뒤 | 내 등수와 낙찰 업체와의 차이, 하한·낙찰·내 값·eatbid 추천을 한 줄에 놓은 그림과 추천의 판정 |
| 그 밖 | 로그인, 새 버전, 등록, eaT 공고 상세 안내, 값을 읽지 못함 |

칸에 들어가는 것은 이렇게 정한다.

- `넣음 N곳`: 이 공고에 넣은 것을 확장이 확인한 내 사업장이다. 펼치면 사업장마다 `넣음`과 `로그인 중`을 적고, 얼마를 넣었는지는 적지 않는다.
  사업장이 하나면 칸을 두지 않는다.
- `이 학교 지난 낙찰`: 하한율이 같은 최근 다섯 건을 추천과 한 눈금자에 놓는다. 넣은 공고면 넣은 값에서 차이를 잰다.
- `최근 1년`: 지금 eaT에 로그인한 사업장 하나의 낙찰 건수와 eatbid 값의 낙찰 건수다. 펼치면 달마다 막대 둘이다.
- `오늘 넣을 공고`: 계정 전체의 목록이고 추천 값은 적지 않는다. 누르면 사이트의 공고 상세를 연다.
- `eatbid에서 이 공고 보기`: 사이트의 공고 상세를 새 탭에 연다. 패널이 등록 사업장과 맞췄으면 그 사업장의 우리 숫자 id를 `?biz=`로 넘겨 상세도
  같은 사업장으로 열린다. 맞춘 사업장이 없으면 공고만 연다. eaT 공고 목록에는 사업자번호가 없어 거기서 누른 `오늘 넣을 공고`도 공고만 연다(#1615).

칸의 자료는 `GET /api/v1/me/businesses/{businessId}/panel-notice?bidNo=…`(operation `getMyPanelNotice`)가, 오늘 목록은
`GET /api/v1/me/panel-today`(operation `listMyPanelTodayNotices`)가 준다. 값을 먼저 그린 뒤에 묻고, 이 주소가 없는 옛 서버면 모르는 칸만 뺀다.
덧붙인 칸(`include`)을 모르는 서버가 400을 내면 덧붙이지 않고 다시 묻는다. 이용권이 없는 계정에는 추천 값만 빠지고 나머지는 보인다. 최근 1년은
사업장마다 10분, 오늘 목록은 계정마다 1분 동안 다시 묻지 않는다.

색 토큰은 사이트 정본 `apps/web/src/styles/themes/eatbid.css`의 밝게 값을 같은 이름으로 옮겨 적었고 `src/panel/tokens.test.ts`가 둘이
같은지 본다. 글꼴은 사이트가 쓰는 Pretendard 파일을 빌드 때 zip에 넣는다. 원격 글꼴은 부르지 않는다. 라이선스 글은
`public/fonts/PRETENDARD-LICENSE.txt`(SIL OFL 1.1)이고 zip에 함께 들어간다.

시안과 나란히 볼 화면은 `EATBID_PANEL_SHOTS_DIR=<폴더> pnpm --filter @eatbid/extension test:e2e e2e/panel-shots.spec.ts`로 찍는다. 상태마다
폭 360·480px, 높이 593·905px의 패널과 가짜 eaT 옆에 붙인 한 장을 남긴다. 값을 주지 않으면 건너뛴다.

### 손으로 눌러 보기

1. `pnpm --filter @eatbid/extension dev:fake`를 켠다. 가짜 Server와 가짜 eaT에 이어, 확장을 실은 Chromium이 상태 목록을 띄운다.
2. 목록에서 상태를 누르면 왼쪽에 가짜 eaT, 오른쪽에 패널이 열린다. 사업장 수가 1·3·10·14곳인 계정은 가짜 Server의 `/__firms?count=N`이 바꾼다.

### 체험 계정으로 운영 사이트에 붙이기(#1698)

`e2e/trial-bench.mjs`는 고객이 보는 답을 eaT 로그인 없이 읽는 자리다. 운영 사이트에 붙인 확장을 실은 크롬 하나를 열고, 체험 계정의 세션 쿠키로 로그인하고, 가짜 eaT에
공고번호와 사업자번호를 띄워 패널이 보인 답을 읽는다. 사이트 화면도 같은 크롬에서 함께 본다.

- 크롬은 `eatbid.net`과 127.0.0.1 말고는 이름을 풀지 못한다(`e2e/walled-browser.mjs`). 진짜 eaT로는 요청이 나가지 않고, 막힌 요청의 주소는 `outsideRequests`에
  남는다. 사이트의 방문 집계(`static.cloudflareinsights.com`)도 막혀 점검이 방문 수에 들지 않는다.
- 쿠키는 부르는 쪽이 `requestCookies`로 넘기며 메모리에만 둔다. 파일로 받거나 내보내지 않고, 크롬 프로필에도 남지 않는다. 체험 세션은 10분짜리라 시험대가 8분마다 새로 받는다.
- 체험 세션은 읽기 전용이라 eaT 관측 남기기를 서버가 거절한다. 점검하며 넣어 본 금액은 투찰 기록이 되지 않는다.
- 시험대로 고객 화면 전체를 점검하는 명령은 `customer-check/`에 있다. 쓰는 순서는 [점검 스킬](../../.agents/skills/eatbid-customer-check/SKILL.md)이 소유한다.

## 금액 넣기·복사(#271)

패널의 추천 아래에 "금액 칸에 넣기"와 "금액 복사" 단추가 있다. ADR 0077의 다섯 조건을 이렇게 지킨다.

1. **사용자가 누를 때만.** 화면을 열거나 값이 도착해도 칸을 건드리지 않는다. 단추를 눌러야 패널 → 격리 쪽(`panel-link.ts`) →
   페이지 쪽(`page-bridge.ts` → `fill-amount.ts`)으로 부탁이 간다.
2. **칸 하나.** 총액 계약의 입찰금액 칸(`mse_eftAllAmt`)만 넣는다. 단가계약(단가 묶음 `div_sub19BidInfo03`이 보임)은 넣을
   칸이 단가 칸(`mse_ctrtUpr`)인데 아직 넣지 않고 복사만 켠다. 동의 칸·다른 입력은 건드리지 않는다(e2e가 넣기 전후를 비교).
3. **제출·서명·저장 길이 없다.** 폼 함수(`fn_calcBidTotAmtPct` 등)·`transaction`을 부르지 않고, Enter·스페이스처럼 단추를
   누를 수 있는 키를 보내지 않는다.
4. **넣은 뒤 다시 읽어 보인다.** 칸 값(MaskEdit `value`, eaT가 투찰 때 읽는 값), 화면 글자, 칸 옆 투찰률 표시(`sta_expBidPct`)를
   다시 읽어 셋이 모두 우리 값과 같을 때만 "추천과 같아요"다. 금액이 다르면 eaT 칸의 금액과
   차이를, 금액은 같은데 화면 표시가 다르면 "eaT 화면 표시가 달라요. 칸을 확인해 주세요"를 보인다. 넣기 답은 넣었는지만 정한다(#1309):
   `done`이면 칸과 대조하고, `refused`면 넣지 못한 것이며, 오류나 답 없음(`unknown`)이면 다시 읽은 칸 값이 부탁한 금액일 때만 들어간
   것으로 본다. 넣은 뒤 사용자가 칸을 고치면 키 입력마다 다시 읽어 같은 판정을 하고,
   이때는 Server에 값을 다시 묻지 않는다(값 표시 장부가 부풀지 않게).
5. **같은 공고·eaT가 넣을 수 있다고 할 때만 켠다.** 입찰 화면(`EPTM300M02`), 패널 값의 공고번호 = 그 순간 칸 옆 공고번호,
   `ds_eftInfo.BID_ABLE_YN=Y`, 칸이 켜져 있음. 페이지 쪽이 넣기 직전에 다시 한 번 확인한다.

넣는 방법은 칸 컴포넌트에 `setFocus()`·`set_value(금액)`을 부른 뒤 칸 입력에 숫자 키 `keyup` 하나를 보내는 것이다. eaT는
투찰률 표시를 칸의 onkeyup에서만 고치므로 키 이벤트가 있어야 사람이 친 것과 같은 화면이 된다. 진짜 eaT가 합성 키에도 반응하는지는
확인하지 못했다(진짜 eaT에 넣어 보지 않는다). 반응하지 않으면 투찰률 표시가 비어 4번이 화면 표시가 다르다고 알린다.

넣기는 우리 기초금액이 eaT 기초가격(`ds_info.BGNG_PRC`)과 같을 때만 켠다. 계약 응답에 기초금액이 없어, Server와 같은 식
(기초금액 × % ÷ 100을 원 단위 올림)에 eaT 기초가격을 넣어 같은 금액이 나오는지로 본다. 패널의 %는 eaT 표시와 같은 셈
(금액 ÷ 기초가격 × 100을 소수 셋째 자리에서 버림)이라, 예컨대 3,960,000원 × 89.217%의 올림 3,532,994원과 89.2175%의
3,533,013원이 모두 89.217%로 보인다.

넣기 결과는 단추 위에 늘 비워 둔 한 줄과 넣기 단추 자리에 뜨므로, 결과가 떠도 단추와 아래 칸이 밀리지 않는다.
다시 그린 뒤 초점은 누른 단추로 돌아가되, 공고나 사업장이 바뀌었으면 돌려주지 않는다. 답을 못 받은 넣기도 칸에 들어간 것을 한 번 확인하면
그 뒤로는 넣은 것으로 대조한다.

패널은 보고 있는 탭의 로딩과 알림만 따른다. 뒤에서 다른 탭을 열거나 다른 창에서 탭을 바꿔도 다시 모으지 않고, 이 창의 탭을
바꾸거나 로그인하고 돌아오면 다시 모은다.

복사는 쉼표 없는 원 금액을 클립보드에 넣는다. 넣기가 꺼진 화면(목록·전체공고현황 상세·마감·단가계약·기초가격 다름)에서도
값이 있으면 켜져 있다.

아직 하지 않은 것: 단가 칸 넣기.

## 넣은 금액과 eaT 판정 남기기(#272)

패널은 한 번 모으기가 끝나면 그 공고의 eaT 관측 하나를 Server에 남긴다
(`POST /api/v1/me/businesses/{businessId}/eat-observations`, operation `recordMyBusinessEatObservation`, ADR 0078 결정 7).

- **싣는 것은 셋뿐이다.** 공고번호, eaT 판정(`ds_eftInfo.BID_ABLE_YN`·`BID_LIMIT_RES` 글 그대로), eaT가 가진 그 업체의
  입찰금액(`ds_eftInfo.EFT_ALL_AMT`, 안 넣었으면 null). eaT 응답 원문·사업자번호·업체 이름·같은 행의 서명·보증서 칸은 읽거나
  싣지 않는다. 사용자가 금액 칸에 치는 중인 값(제출 전)도 싣지 않는다.
- **eaT에 요청을 더 보내지 않는다.** 이 값들은 eaT가 상세 화면을 열 때 이미 불러 둔 데이터에 있어, 페이지 쪽 스크립트가 다른
  값과 함께 꺼낸다. 확장이 상세 조회(`selectBidDtl.do`)를 직접 부르지 않으므로 `DO_EFT_YN` 값을 고를 일도 없고, 금지 검사가
  번들의 `DO_EFT_YN` `Y`를 막는다.
- **셋 중 하나라도 못 읽었으면 보내지 않는다.** 판정이 Y·N이 아니거나 금액 꼴이 어긋나면(0·소수·다른 글자) 모름이다. 모름을
  "안 넣음"으로 고쳐 남기지 않는다.
- **같은 관측은 한 번이다.** 패널은 이 패널이 이미 남긴 (사업장, 공고, 판정, 금액)을 다시 보내지 않고, Server도 같은 내용이면
  줄을 늘리지 않는다. 투찰 뒤 eaT가 상세를 다시 읽어 금액이 생기면 새 관측이다. 못 남겼으면 다음 모으기에서 다시 보낸다.
  관측은 화면에 아무것도 그리지 않는다.
- 학습 맞춤 스위치·공고 배정과 상관없이 등록한 업체면 남긴다. 열린 공고에서 그 번호를 못 찾으면 Server가 남기지 않는다.

### 고정 id와 Origin

Server는 상태를 바꾸는 요청의 `Origin`을 허용 목록(`CORS_ORIGINS`)과 정확히 맞춘다(ADR 0032 §9). 압축해제로 설치한 확장은
id가 설치 폴더에서 셈해져 PC마다 다르므로, manifest에 크롬 웹 스토어가 정한 공개 키(`key`)를 넣어 id를
`cioiadncpcloimkghdbabhjpdmlcignh`로 고정했다(`scripts/extension-identity.mjs`, ADR 0079). 스토어 설치본과 직접 설치본이 같은 id다.
운영·dev Server의 `CORS_ORIGINS`에 이 origin이 있다(`infra/envs/*/patches/server-secret-env.patch.yaml`). 옛 직접 설치본의 id는
쓰는 PC가 없어 2026-12-11에 뺐다(#784). 인증 provider에는 웹 origin만 넘긴다.
개인 키는 두지 않았다 — 배포가 zip이라 `.crx` 서명이 없다. id가 바뀌면 저장소의 키와 두 환경의 허용 목록을 함께 바꾼다.

이미 깐 판(키가 없던 #272 이전 판)은 id가 다르다. 이 판으로 바꿀 때는 `chrome://extensions`에서 옛 eatbid를 지우고 새로
"압축해제된 확장 프로그램을 로드"한다. 그다음 판부터는 아래 설치 순서의 덮어 풀기·새로고침으로 된다.

## 금지 경계

`pnpm --filter @eatbid/extension build`는 빌드 산출물을 `scripts/forbidden-scan.mjs`로 훑는다. eaT 저장 주소
(`saveEftPrc` 등 `EftPrc` 계열), 입찰·입찰취소 단추 이름, `DO_EFT_YN` 값 `Y`, eaT 화면에 들어가는 스크립트의
누르기·제출 코드가 있으면 zip을 만들지 않고 실패한다.

## 연습 화면

확장 안에 가짜 eaT 화면이 들어 있다(`src/entrypoints/practice`, 주소 `chrome-extension://<확장 id>/practice.html`).
인터넷과 eaT 로그인 없이 확장을 눌러 볼 수 있다. 툴바의 eatbid 단추를 오른쪽 클릭한 메뉴의 "연습 화면"으로 연다
(값 화면에서는 단추를 뺐다, #318). 우리 사이트(Web)에는 두지 않는다(eaT를 흉내 낸 화면을 우리 도메인에 공개하지 않는다).

연습 화면은 확장이 읽는 eaT 구조(가짜 `nexacro.getApplication()`, 앞 창 폼 주소, 공고번호 입력칸, `ds_brNo`·`ds_eftInfo`,
잘린 업체 이름)와 입찰금액 칸, 입찰 단추 자리만 흉내 낸다. eaT 원본 화면 코드·로고는 넣지 않았고
(원본 사본은 저장소 밖 `F:\eatbid-local\eat-capture`), 입찰 단추 id도 eaT의 진짜 이름을 쓰지 않는다. 연습 화면도 확장
산출물이라 금지 검사를 똑같이 받기 때문이다. 입찰금액 칸은 MaskEdit처럼 칸 값과 화면 글자가 따로 있고, 칸 옆 투찰률 표시는 키를 뗄 때만 고쳐진다. 금액 넣기·복사도 여기서 눌러 볼 수 있다.

## 시험

- `pnpm --filter @eatbid/extension test`: 금지 검사의 음성 시험과 단위 시험, 타입 검사.
- `pnpm --filter @eatbid/extension test:e2e`: 시험 주소로 빌드한 확장을 깐 Chromium으로 연습 화면을 연다. 하나는 확장 안
  주소로, 하나는 같은 파일을 `fake-eat/serve.mjs`가 127.0.0.1에서 내주는 주소로 연다(eaT 화면에 들어가는 content script는
  `chrome-extension://` 페이지에 붙지 않아서다). 연습 화면은 주소의 `bidNo`·`firm`·`brno`로 공고번호와 로그인 업체를(`none`이면 지운다),
  `screen`(`bid`·`view`·`list`)으로 화면을(주소가 `/eat/start`면 로그인 전 첫 화면), `able=N`·`reason`으로 마감 공고 판정을, `base`로 기초가격을, `contract=unit`으로
  단가계약을, `field=none`으로 칸 없음을, `synthetic=ignore`로 합성 키를 무시하는 eaT를, `submitted`로 이미 넣은 금액을 흉내 낸다.
  금액 열은 진짜 eaT처럼 글자가 아니라 `Decimal` 객체로 준다(#1351). 같은 탭의 상태는
  `window.fakeEat.set({...})`로 바꾼다. 우리 Server 대신 `e2e/fake-server.mjs`가 사이트 로그인 쿠키를 심고 계약 schema로 확인한 고정 응답을
  준다. eaT 관측 POST는 진짜 Server처럼 고정 확장 origin이 아니면 403으로 막는다. 패널은 보통 탭으로 열고 `?tab=<탭 id>`로 읽을 탭을 정한다(Playwright는 툴바 단추를 누를 수 없다). 시험 브라우저는
  127.0.0.1 밖의 이름을 풀지 못하고, 밖으로 나간 요청이 하나라도 있으면 실패한다. 진짜 eaT(`ns.eat.co.kr`)로는 시험하지 않는다.

## 받는 곳과 설치

사장님 PC는 크롬 웹 스토어의 비공개 링크로 설치하고, 업데이트는 크롬이 받는다(ADR 0079). 등록 정보 초안과 첫 게시 순서는
[`STORE.md`](STORE.md)에 있다.

운영 release tag(`release/vX.Y.Z`)가 붙으면 CI(`build.yml`의 `extension-release`)가 그 tag의 GitHub Release에 zip 둘을 올린다.

- `eatbid-extension-X.Y.Z-chrome.zip`: 직접 설치용. manifest에 `key`가 있어 어느 PC에서도 id가 같다.
- `eatbid-extension-X.Y.Z-chrome-store.zip`: 스토어 올림용. 스토어는 `key`가 있는 zip을 거절하므로 `key`만 뺐고 번들은 같다
  (`pnpm --filter @eatbid/extension build:store`). CI가 zip 안 manifest에 `key`가 없는지 본다.

스토어 비밀값 넷(`STORE.md` 5단계)이 있으면 CI가 스토어 zip을 `wxt submit`(스토어 API v2·서비스 계정)으로 제출해 심사에 넣는다.
없으면 건너뛴다. PR마다 도는 `validate.yml`도 직접 설치용 zip을 artifact로 남긴다(`eatbid-extension-<package 버전>-<커밋 7자>`, 30일).

스토어 심사가 막혔거나 스토어로 옮기기 전에는 아래처럼 직접 설치한다(개발자 모드). 크롬은 Windows·맥에서 스토어 밖 설치를 개발용으로만
둔다.

직접 설치 순서(크롬·엣지):

1. 저장소의 Releases에서 가장 최근 `eatbid-extension-…-chrome.zip`을 받는다.
2. zip을 지우지 않을 폴더(예: `문서\eatbid-extension`)에 압축을 푼다. 크롬이 이 폴더를 계속 읽으므로 옮기거나 지우면
   확장이 꺼진다.
3. 크롬 주소창에 `chrome://extensions`를 열고 오른쪽 위 "개발자 모드"를 켠다. 엣지는 `edge://extensions`.
4. "압축해제된 확장 프로그램을 로드합니다"를 누르고 2에서 푼 폴더(안에 `manifest.json`이 있는 폴더)를 고른다.
5. 툴바의 퍼즐 단추에서 eatbid를 고정한다. eatbid 단추를 누르면 오른쪽에 사이드 패널이 열린다.
6. 처음이면 eatbid 단추를 오른쪽 클릭해 "연습 화면"을 열어 본다.

직접 설치한 확장을 새 버전으로 바꿀 때는 새 zip을 같은 폴더에 덮어 풀고 `chrome://extensions`의 eatbid 카드에서 새로고침 단추를 누른다.
