# 0079 — 확장은 크롬 웹 스토어 비공개 링크로 배포한다

- Status: Accepted
- Date: 2026-12-08
- Supersedes: [ADR 0078](0078-browser-extension-as-fourth-deployable.md) 결정 6(배포: zip을 받아 개발자 모드로 설치, 스토어는
  범위 밖). 0078의 나머지 결정은 그대로다.
- 관련 작업: #319(스토어 등록), #227(브라우저 확장), [ADR 0077](0077-extension-fills-amount-on-user-click.md)
- 승인: 사용자(제품 소유자) 결정, 2026-12-08

## Context

0078은 CI가 만든 zip을 사용자가 풀어 `chrome://extensions`의 개발자 모드로 설치하게 했다. 쓰는 사람이 사용자 B 업체 한 곳뿐이라
충분하다고 봤지만, 이 방식에는 세 가지 문제가 있다.

- **크롬이 정한 설치 길이 아니다.** 크롬 문서는 Windows와 macOS의 설치가 크롬 웹 스토어에서 와야 한다고 적는다("Windows and Mac
  installs must come from Chrome Web Store"). 예외는 관리자가 기업 정책으로 관리하는 PC다. 압축해제 설치는 확장을 만드는 사람이
  시험할 때 쓰는 길이다. 사장님 PC는 기업 정책으로 관리하지 않는다.
- **업데이트가 사람 손이다.** 새 버전마다 zip을 받아 같은 폴더에 덮어 풀고 카드에서 새로고침을 눌러야 한다. 스토어에서 받은 확장은
  크롬이 알아서 업데이트한다.
- **폴더가 곧 설치다.** 푼 폴더를 옮기거나 지우면 확장이 꺼진다.

같은 날 앞서 "등록비 때문에 보류"로 닫았다가, 사용자가 PC에 업데이트 스크립트를 까는 식의 우회를 하지 않고 크롬 공식 방식으로
바로 가기로 다시 정했다(#319 댓글 2026-12-08 밤).

## Decision

1. **스토어 비공개 링크(unlisted).** 확장은 크롬 웹 스토어에 공개 범위 `비공개 링크(Unlisted)`로 올린다. 스토어 목록·검색에 나오지
   않고 주소를 아는 사람만 설치한다. 값과 분석을 계약 업체에만 준다는 제품 정의에 맞춘다. 검색 노출(Public)은 사용자가 따로 정한다.
   공개 범위는 대시보드 설정이며 CI가 바꾸지 않는다.
   - (2026-12-11 사장님 결정, PDR-0017 결정 3이 까닭을 고침: 값은 이용권과 자리가 막고(ADR 0089·0116), 비공개 링크는 검색 노출을 막는다.
     그래서 스토어 주소는 이용권 전에도 랜딩과 `내 계정`의 `크롬에 추가`에 싣는다(#771·#659). 주소는 web
     `shared/lib/external-urls.ts`의 `EXTENSION_STORE_URL` 하나다.)
2. **스토어용 zip은 `key`를 뺀다.** 스토어는 manifest에 `key`가 있는 zip을 받지 않는다. id는 스토어가 처음 올릴 때 정한다.
   CI는 같은 번들에서 manifest `key`만 뺀 `…-chrome-store.zip`을 하나 더 만든다(`pnpm --filter @eatbid/extension build:store`).
   빌드 mode는 바꾸지 않아 번들 파일은 직접 설치용과 같고, 빠졌는지는 CI가 zip 안 manifest를 열어 본다.
3. **id는 스토어 것 하나로.** 첫 업로드 뒤 대시보드 Package 탭의 공개키를 manifest `key`(`scripts/extension-identity.mjs`)에 넣는다.
   그러면 개발·e2e 빌드와 직접 설치본도 스토어 id를 쓴다. 그 origin으로 Server `CORS_ORIGINS`를 바꾸고, 옛 id는 사용자 B PC가
   스토어 설치로 옮길 때까지만 허용 목록에 남긴다. 이 교체는 사용자가 첫 업로드를 마친 뒤의 후속 변경이다(#319).
4. **CI가 새 버전을 제출한다.** `build.yml` `extension-release`가 release tag마다 WXT 내장 `wxt submit`(publish-browser-extension)으로
   스토어 zip을 올리고 심사에 넣는다. 스토어 API v1.1은 2026-10-15에 멈췄으므로 v2와 서비스 계정을 쓴다. 비밀값
   `CHROME_EXTENSION_ID`·`CHROME_PUBLISHER_ID`·`CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL`·`CHROME_SERVICE_ACCOUNT_PRIVATE_KEY`가
   모두 있을 때만 돈다. 없으면 건너뛰고 지금처럼 zip만 GitHub Release에 붙는다. 첫 목록 만들기·첫 게시는 사용자가 대시보드에서 한다.
5. **GitHub Release zip은 남긴다.** 직접 설치용 zip(`key` 있음)은 계속 릴리스에 붙는다. 스토어 심사가 막혔을 때 되돌아갈 길이고,
   사용자 B PC가 스토어 설치로 옮기기 전까지 쓰는 길이다. 사장님께 권하는 설치는 스토어다.
6. **개인정보처리방침은 사이트가 소유한다.** 스토어가 요구하는 방침 주소는 Web의 공개 화면 `/privacy`다(로그인 없이 열림,
   non-`/api`). 확장이 읽는 eaT 값과 Server에 남는 값(#272), eaT 저장 주소를 부르지 않는다는 점(ADR 0077)을 적는다. 확장이 읽고
   보내는 값이 바뀌면 이 화면을 같은 변경에서 고친다.

## Consequences

- 사장님 PC는 스토어 링크로 한 번 설치하면 업데이트를 크롬이 받는다. 개발자 모드 경고와 폴더 관리가 없어진다.
- 새 버전은 스토어 심사를 거쳐야 사용자에게 닿는다. 심사 시간만큼 늦고, 심사에서 막힐 수 있다. 급한 수정은 심사가 끝날 때까지
  릴리스 zip으로 직접 설치하는 길이 남는다.
- 스토어 등록 정보(한 가지 목적, 권한별 이유, 데이터 사용 공개)를 저장소가 소유한다(`apps/extension/STORE.md`). 권한이나 보내는
  값을 바꾸면 그 초안과 `/privacy`를 같이 고친다.
- 개발자 계정 등록·결제·약관 동의·서비스 계정 키 발급은 사용자가 한다. 에이전트는 비밀값을 보거나 출력하지 않는다.
- 0078 결정 4의 금지 검사는 두 zip 모두에 돈다(`build:done` hook).

## Rejected alternatives

- **개발자 모드 설치 유지 + PC 업데이트 스크립트** — 크롬이 정한 길이 아니고, 사장님 PC에 우리 스크립트를 상주시키는 우회다.
- **기업 정책(ExtensionInstallForcelist)으로 자체 호스팅** — 관리 PC가 아니어서 정책을 넣는 것 자체가 우회이고, `.crx` 서명 키와
  업데이트 주소를 우리가 운영해야 한다.
- **스토어 공개(Public)** — 계약 업체 밖에 노출할 이유가 없다. 사용자 결정으로 남긴다.
- **zip 하나(`key` 포함)로 스토어에 올리기** — 스토어가 거절한다.
- **스토어 zip을 WXT 빌드 mode(`--mode store`)로 만들기** — production mode가 아니면 WXT가 로그 코드를 번들에 남겨 두 zip의 코드가
  달라진다.
- **OAuth 클라이언트 + refresh token** — 스토어 API v1.1의 방식이며 v1.1은 멈췄다. 지금 도구(publish-browser-extension 6.2)의 v2는
  서비스 계정만 받는다.

## 출처

- 설치 길: https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions
- 공개 범위: https://developer.chrome.com/docs/webstore/cws-dashboard-distribution
- manifest key: https://developer.chrome.com/docs/extensions/reference/manifest/key
- 스토어 API와 서비스 계정: https://developer.chrome.com/docs/webstore/using-api ,
  https://developer.chrome.com/docs/webstore/service-accounts
- WXT 게시: https://wxt.dev/guide/essentials/publishing.html
