# 크롬 웹 스토어 등록 — 등록 정보 초안과 첫 게시 안내

확장은 크롬 웹 스토어에 `비공개 링크(Unlisted)`로 올린다([ADR 0079](../../docs/adr/0079-extension-distributed-via-chrome-web-store-unlisted.md)).
이 문서는 대시보드 칸에 붙일 글(1부)과 사장님이 누를 순서(2부)를 소유한다. 확장의 권한이나 보내는 값을 바꾸면 1부와 사이트
`/privacy`(`apps/web/src/app/privacy/page.tsx`)를 같은 변경에서 고친다.

## 1부. 등록 정보 초안

### 스토어 등록정보(Store listing)

- **이름**: eatbid (manifest `name`에서 온다)
- **짧은 설명**(manifest `description`, 132자 이하): eaT 화면 옆 사이드 패널에 eatbid 값을 띄운다.
- **카테고리**: 업무 도구(Workflow & Planning)
- **언어**: 한국어
- **자세한 설명**:

  ```text
  eatbid 계약 업체가 eaT(학교급식 전자조달) 공고 화면을 보면서 eatbid 값을 함께 보는 도구입니다.

  · eaT 공고 상세를 열면 오른쪽 사이드 패널에 그 업체의 eatbid 값(기초금액 대비 %와 원 금액)이 뜹니다.
  · 같은 학교의 지난 낙찰과, 개찰이 끝난 공고의 결과를 함께 보여 줍니다.
  · 금액 칸에 넣기를 누르면 eaT 입찰금액 칸 하나에 그 값을 넣고, 칸을 다시 읽어 같은 값이 들어갔는지 보여 줍니다.
  · 금액 복사를 누르면 원 금액을 클립보드에 넣습니다.
  · eaT 공고 화면의 eatbid 열기 단추나 크롬의 확장 단추를 누르면 사이드 패널이 열립니다.
  · eatbid 사이트에서 eaT에서 열기를 누르면 eaT에서 그 공고 화면을 엽니다.

  입찰서 제출과 공동인증서 서명은 사용자가 eaT에서 직접 합니다. 확장은 입찰서를 내거나 서명하지 않습니다.
  eatbid 사이트(eatbid.net)에 로그인한 계약 업체만 값을 받습니다.
  ```

- **아이콘**: 128×128 PNG `public/icon/128.png`(96×96 그림 + 둘레 16px 투명 여백, 스토어 규격). manifest `icons`·`action`이 쓰는
  16·32·48·128과 같은 원본 `art/icon.svg`(#240 토큰 주 색 바탕에 흰 `e`)에서 `pnpm --filter @eatbid/extension icons:write`로 만든다.
  PNG는 손으로 고치지 않는다. 대시보드 아이콘 칸에도 이 128 파일을 올린다.
- **스크린샷**: 1280×800 꽉 채운 그림 둘. `EATBID_STORE_SHOTS_DIR=<폴더> pnpm --filter @eatbid/extension test:e2e e2e/store-shots.spec.ts`가
  왼쪽 공고 상세 자리표시와 패널을 나란히 `store-01-value.png`(값)·`store-02-filled.png`(금액 칸에 넣음)로 찍는다. 확장은 연습 화면(가짜
  eaT)에서 돌고, 왼쪽 그림만 eaT 로고·상표와 입찰 단추 없는 회색 자리표시로 바꾼다. 업체 이름은 `연습 업체`이고 진짜 eaT는 열지 않는다. 그림은 저장소에 두지 않고 올릴 때마다 만든다.

### 개인정보 보호 관행(Privacy practices)

- **한 가지 목적(Single purpose)**:

  ```text
  eaT 공고 화면 옆 사이드 패널에 사용자의 eatbid 계정이 받는 그 공고의 eatbid 값과 낙찰 기록을 보여 주고, 사용자가 누를 때 eaT에서 그 공고를 열거나 입찰금액 칸에 그 값을 넣습니다.
  ```

- **권한별 이유(Permission justification)**:

  | 권한 | 이유(대시보드에 붙일 글) |
  | --- | --- |
  | `sidePanel` | eaT 공고 화면을 가리지 않고 옆에 eatbid 값을 띄우는 사이드 패널을 엽니다. |
  | `contextMenus` | 확장 단추 오른쪽 클릭 메뉴에 인터넷 없이 확장을 눌러 볼 수 있는 연습 화면 항목 하나를 둡니다. |
  | host `https://eatbid.net/*` | 사용자가 로그인한 eatbid 계정으로 그 공고의 eatbid 값과 낙찰 기록을 받고, eaT에서 읽은 넣을 수 있는지와 넣은 금액을 그 계정에 남깁니다. |
  | content script `https://ns.eat.co.kr/*` | eaT 공고 화면에 사이드 패널을 여는 단추 하나를 그립니다. 그 화면에서 공고번호·로그인 업체·넣을 수 있는지를 읽고, 사용자가 누를 때 입찰금액 칸 하나에 값을 넣거나 eatbid 사이트에서 고른 공고 화면을 엽니다. eaT host 권한은 받지 않습니다. |
  | 원격 코드(Remote code) | 쓰지 않음. 모든 코드는 패키지 안에 있습니다. |

- **데이터 사용(Data usage)** — 수집하는 항목에 체크:
  - `웹사이트 콘텐츠(Website content)`: eaT 화면의 공고번호, 넣을 수 있는지와 사유, 넣은 입찰금액.
  - `인증 정보(Authentication information)`: 체크하지 않는다. 확장은 eatbid 로그인 쿠키를 읽지 않고 브라우저가 eatbid.net 요청에 싣는다.
    심사가 쿠키 전송도 인증 정보로 본다고 하면 체크한다.
    로그인 연장(#1663)은 세션 확인의 답을 받는데, 그 안의 세션 토큰은 쓰거나 저장하거나 다른 곳에 보내지 않고 갱신을 권하는지만 본다.
  - 그 밖의 항목(개인 식별 정보·건강·금융·위치·웹 기록·사용자 활동·개인 통신)은 체크하지 않는다. 사업자번호와 업체 이름은 확장 안에서
    등록 사업장과 맞추는 데만 쓰고 보내지 않는다.
- **세 가지 확인(Certify)**: 모두 체크한다 — 승인된 사용 사례 밖으로 팔거나 넘기지 않음, 주 목적과 무관하게 쓰지 않음, 신용도 판단·대출에
  쓰지 않음.
- **개인정보처리방침 URL**: `https://eatbid.net/privacy`

### 배포(Distribution)

- **공개 범위(Visibility)**: `비공개 링크(Unlisted)`
- **지역**: 대한민국만
- **결제**: 무료

## 2부. 사장님이 누를 순서

에이전트는 결제·약관 동의·계정 만들기를 하지 않고 비밀값을 보거나 출력하지 않는다. 아래는 모두 사장님이 직접 한다.

### 1. 개발자 계정 등록

1. 확장을 올릴 구글 계정으로 [크롬 웹 스토어 개발자 대시보드](https://chrome.google.com/webstore/devconsole)에 들어간다.
2. 개발자 약관에 동의하고 등록비(1회)를 낸다. 게시자 이름·연락 이메일을 넣고 이메일 확인을 마친다.
   - 공식 안내: https://developer.chrome.com/docs/webstore/register
3. 대시보드 주소 `https://chrome.google.com/webstore/devconsole/<게시자 ID>`의 `<게시자 ID>`를 적어 둔다(5단계의
   `CHROME_PUBLISHER_ID`). 계정(Account) 화면에서도 보인다.

### 2. 첫 zip 업로드(게시하지 않음)

1. 저장소 Releases의 최근 release에서 `eatbid-extension-X.Y.Z-chrome-store.zip`을 받는다. 이름 끝이 `-store`인 zip이어야 한다.
   스토어는 manifest에 `key`가 있는 zip을 거절하고, `-store`가 아닌 zip에는 `key`가 있다.
   - 로컬에서 만들려면: `pnpm --filter @eatbid/extension build:store` → `apps/extension/.output/eatbid-extension-*-chrome-store.zip`
2. 대시보드에서 `새 항목(New item)`을 누르고 그 zip을 올린다.
3. 1부의 글을 `스토어 등록정보`·`개인정보 보호 관행`·`배포` 칸에 붙인다. 아직 `게시 제출`은 누르지 않는다.
   - 공식 안내: https://developer.chrome.com/docs/webstore/publish

### 3. Package 탭 공개키 복사

1. 항목의 `패키지(Package)` 탭에서 `공개 키 보기(View public key)`를 누른다.
2. `-----BEGIN PUBLIC KEY-----`와 `-----END PUBLIC KEY-----` 사이 글을 줄바꿈 없이 한 줄로 이어 붙여 #319에 남긴다(공개키라 비밀이 아니다).
   항목 id(32자)도 함께 적는다. 에이전트가 이 키로 manifest `key`와 Server `CORS_ORIGINS`를 바꾸는 후속 PR을 연다.
   - 공식 안내: https://developer.chrome.com/docs/extensions/reference/manifest/key

### 4. 스토어 API용 서비스 계정 만들기

스토어 API v1.1(OAuth 클라이언트와 refresh token)은 2026-10-15에 멈췄다. CI는 v2와 서비스 계정으로 제출한다.

1. [Google Cloud 콘솔](https://console.cloud.google.com/)에서 프로젝트를 하나 만들거나 고른다.
2. 검색창에 `Chrome Web Store API`를 쳐서 `사용(Enable)`을 누른다.
3. `IAM 및 관리자 → 서비스 계정`에서 서비스 계정을 만든다. 역할(권한)은 주지 않는다.
4. 그 서비스 계정의 `키 → 키 추가 → 새 키 만들기 → JSON`으로 키 파일을 받는다. 이 파일은 비밀이다. 저장소·메신저에 올리지 않는다.
5. 개발자 대시보드의 `계정(Account)` 화면에서 서비스 계정 이메일(`…@….iam.gserviceaccount.com`)을 더한다. 게시자 하나에 서비스 계정
   하나만 넣을 수 있다.
   - 공식 안내: https://developer.chrome.com/docs/webstore/service-accounts ,
     https://developer.chrome.com/docs/webstore/using-api

### 5. GitHub 비밀값 넣기

저장소 `Settings → Secrets and variables → Actions → New repository secret`에서 넷을 넣는다.

| 이름 | 값 |
| --- | --- |
| `CHROME_EXTENSION_ID` | 2단계에서 만든 항목 id(32자) |
| `CHROME_PUBLISHER_ID` | 1단계에서 적은 게시자 ID |
| `CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL` | JSON 키 파일의 `client_email` 값 |
| `CHROME_SERVICE_ACCOUNT_PRIVATE_KEY` | JSON 키 파일의 `private_key` 값(앞뒤 따옴표만 빼고 그대로. `\n`이 글자로 들어가도 CI가 줄바꿈으로 바꾼다) |

넷이 다 있어야 CI가 제출한다. 하나라도 비면 제출을 건너뛰고 zip만 릴리스에 붙는다(`build.yml` `extension-release`).
WXT 안내: https://wxt.dev/guide/essentials/publishing.html

### 6. 첫 게시

1. 대시보드에서 항목의 빈칸(1부의 아이콘·스크린샷 포함)을 채우고 `검토를 위해 제출(Submit for review)`을 누른다.
2. 심사가 끝나면 `배포` 탭의 비공개 링크 주소를 사용자 B PC 크롬에서 열고 `Chrome에 추가`를 누른다.
3. 사용자 B PC에 개발자 모드로 깐 옛 eatbid는 3단계의 후속 PR이 배포된 뒤 `chrome://extensions`에서 지운다. 그 전에는 옛 것을
   쓰고, 스토어 것은 그 PR 뒤에 켠다 — 스토어 것은 id가 달라 그 전까지 eatbid 서버가 관측 남기기를 거절한다.

그다음부터는 release tag마다 CI가 새 버전을 제출하고, 심사가 끝나면 크롬이 알아서 업데이트한다.
