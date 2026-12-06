# apps/extension

eaT 화면 옆 크롬 사이드 패널에 eatbid 값을 띄우는 브라우저 확장이다. 네 번째 배포 단위이며(ADR 0078),
금액 칸 채우기의 범위는 ADR 0077이 정한다.

## 칸 넷과 의존 방향

화면 → 판단 ← 어댑터, 백그라운드 → 계약.

| 칸 | 맡는 일 | import할 수 있는 칸 |
| --- | --- | --- |
| `src/eat-adapter` | eaT 화면·응답을 아는 유일한 곳 | `judge` |
| `src/judge` | 순수 규칙 | 없음 |
| `src/panel` | 사이드 패널 화면 | `judge` |
| `src/background` | 우리 Server와의 통신·로그인 상태 | 없음 |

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
세션 쿠키(`HttpOnly`, `SameSite=Lax`)를 싣는다. 확장은 토큰을 받거나 저장하지 않고 쿠키를 읽지도 못한다. 사이트에서
로그아웃하면 확장도 로그아웃된다. 패널의 "로그인"·"사이트에서 로그아웃"은 사이트 화면을 열 뿐이다(사이트의 쓰기 요청은
Origin 검사를 받으므로 확장이 직접 보내지 않는다).

사이트 주소는 빌드 때 정한다. 배포 zip은 `https://eatbid.net`이고, 바꾸려면 `EATBID_EXTENSION_SITE_ORIGIN`을 주고 빌드한다.
e2e 빌드(`scripts/build-for-e2e.mjs`)만 127.0.0.1의 가짜 Server와 가짜 eaT 주소를 넣는다.

### eaT에서 읽는 곳(#280)

2026-12-06 로그인한 진짜 eaT를 조회만 해서 확인했다(사본은 저장소 밖 `F:\eatbid-local\eat-capture\snapshots`).

- 사업자번호는 화면 글자 어디에도 없고, 앱 전역 로그인 정보(`gds_UserInfo`)에도 없다. 공고 상세 화면의 데이터 `ds_brNo`
  첫 행의 `BRNO`에만 있다. 그래서 공고 목록에서는 로그인했어도 등록과 맞출 수 없고 패널은 "공고를 열면 값이 나와요"다.
- 머리의 업체 이름 글자는 잘려 있다. 이름은 `ds_brNo.CNPT_NM`, 목록에서는 `gds_UserInfo.CNPT_NM`을 쓴다.
- 공고번호는 상세의 읽기 전용 입력칸 `edt_elctrnBidNo`의 value다.
- 화면은 앞 창 `div_work.url`로 가른다. `EPTM300M02`(내공고현황에서 연 상세)만 금액 칸과 입찰 단추가 있고,
  `EPTM301M02`(전체공고현황에서 연 상세)는 같은 공고를 보여 주지만 넣을 수 없다.
- 넣을 수 있는지는 `ds_eftInfo.BID_ABLE_YN`·`BID_LIMIT_RES`가 말한다. 마감 공고에서도 금액 칸은 켜져 있어 칸이 있다고 넣을
  수 있는 것이 아니다.

이 값들은 페이지 JavaScript에만 있어 격리 world content script로는 읽을 수 없다. 그래서 eaT 페이지 쪽(MAIN world) content
script(`entrypoints/eat-state.content.ts`)가 값만 꺼내 같은 창의 `postMessage`로 격리 쪽에 넘긴다. eaT에 요청을 더 보내지
않는다(상세 조회를 확장이 직접 부르는 안은 eaT host 권한과 eaT 요청 기록을 늘려 고르지 않았다).

judge는 화면 종류와 eaT 판정을 패널에 넘기지만(`PanelView.bidPlace`) 패널은 아직 그리지 않는다. 아홉 상태 시안에 그 문구가
없어서다. 이미 넣은 공고의 상세가 어떻게 보이는지와 로그아웃 상태의 머리는 아직 실측하지 못했다.

## 금지 경계

`pnpm --filter @eatbid/extension build`는 빌드 산출물을 `scripts/forbidden-scan.mjs`로 훑는다. eaT 저장 주소
(`saveEftPrc` 등 `EftPrc` 계열), 입찰·입찰취소 단추 이름, `DO_EFT_YN` 값 `Y`, eaT 화면에 들어가는 스크립트의
누르기·제출 코드가 있으면 zip을 만들지 않고 실패한다.

## 연습 화면

확장 안에 가짜 eaT 화면이 들어 있다(`src/entrypoints/practice`, 주소 `chrome-extension://<확장 id>/practice.html`).
인터넷과 eaT 로그인 없이 확장을 눌러 볼 수 있다. 사이드 패널의 "연습 화면" 단추나, 툴바의 eatbid 단추를 오른쪽
클릭한 메뉴의 "연습 화면"으로 연다. 우리 사이트(Web)에는 두지 않는다(eaT를 흉내 낸 화면을 우리 도메인에 공개하지 않는다).

연습 화면은 확장이 읽는 eaT 구조(가짜 `nexacro.getApplication()`, 앞 창 폼 주소, 공고번호 입력칸, `ds_brNo`·`ds_eftInfo`,
잘린 업체 이름)와 입찰금액 칸, 입찰 단추 자리만 흉내 낸다. eaT 원본 화면 코드·로고는 넣지 않았고
(원본 사본은 저장소 밖 `F:\eatbid-local\eat-capture`), 입찰 단추 id도 eaT의 진짜 이름을 쓰지 않는다. 연습 화면도 확장
산출물이라 금지 검사를 똑같이 받기 때문이다. 금액 넣기·복사 단추는 #271이 패널에 더하면 여기서 눌러 볼 수 있다.

## 시험

- `pnpm --filter @eatbid/extension test`: 금지 검사의 음성 시험과 단위 시험, 타입 검사.
- `pnpm --filter @eatbid/extension test:e2e`: 시험 주소로 빌드한 확장을 깐 Chromium으로 연습 화면을 연다. 하나는 확장 안
  주소로, 하나는 같은 파일을 `fake-eat/serve.mjs`가 127.0.0.1에서 내주는 주소로 연다(eaT 화면에 들어가는 content script는
  `chrome-extension://` 페이지에 붙지 않아서다). 연습 화면은 주소의 `bidNo`·`firm`·`brno`로 공고번호와 로그인 업체를(`none`이면 지운다),
  `screen`(`bid`·`view`·`list`)으로 화면을, `able=N`·`reason`으로 마감 공고 판정을 바꾼다. 같은 탭의 상태는
  `window.fakeEat.set({...})`로 바꾼다. 우리 Server 대신 `e2e/fake-server.mjs`가 사이트 로그인 쿠키를 심고 계약 schema로 확인한 고정 응답을
  준다. 패널은 보통 탭으로 열고 `?tab=<탭 id>`로 읽을 탭을 정한다(Playwright는 툴바 단추를 누를 수 없다). 시험 브라우저는
  127.0.0.1 밖의 이름을 풀지 못하고, 밖으로 나간 요청이 하나라도 있으면 실패한다. 진짜 eaT(`ns.eat.co.kr`)로는 시험하지 않는다.

## 받는 곳과 설치

운영 release tag(`release/vX.Y.Z`)가 붙으면 CI(`build.yml`의 `extension-release`)가 그 tag의 GitHub Release에
`eatbid-extension-X.Y.Z-chrome.zip`을 올린다. PR마다 도는 `validate.yml`도 같은 zip을 artifact로 남긴다
(`eatbid-extension-<package 버전>-<커밋 7자>`, 30일).

설치 순서(크롬·엣지):

1. 저장소의 Releases에서 가장 최근 `eatbid-extension-…-chrome.zip`을 받는다.
2. zip을 지우지 않을 폴더(예: `문서\eatbid-extension`)에 압축을 푼다. 크롬이 이 폴더를 계속 읽으므로 옮기거나 지우면
   확장이 꺼진다.
3. 크롬 주소창에 `chrome://extensions`를 열고 오른쪽 위 "개발자 모드"를 켠다. 엣지는 `edge://extensions`.
4. "압축해제된 확장 프로그램을 로드합니다"를 누르고 2에서 푼 폴더(안에 `manifest.json`이 있는 폴더)를 고른다.
5. 툴바의 퍼즐 단추에서 eatbid를 고정한다. eatbid 단추를 누르면 오른쪽에 사이드 패널이 열린다.
6. 처음이면 패널의 "연습 화면"을 눌러 본다.

새 판으로 바꿀 때는 새 zip을 같은 폴더에 덮어 풀고 `chrome://extensions`의 eatbid 카드에서 새로고침 단추를 누른다.
