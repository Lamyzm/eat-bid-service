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

## 금지 경계

`pnpm --filter @eatbid/extension build`는 빌드 산출물을 `scripts/forbidden-scan.mjs`로 훑는다. eaT 저장 주소
(`saveEftPrc` 등 `EftPrc` 계열), 입찰·입찰취소 단추 이름, `DO_EFT_YN` 값 `Y`, eaT 화면에 들어가는 스크립트의
누르기·제출 코드가 있으면 zip을 만들지 않고 실패한다.

## 연습 화면

확장 안에 가짜 eaT 화면이 들어 있다(`src/entrypoints/practice`, 주소 `chrome-extension://<확장 id>/practice.html`).
인터넷과 eaT 로그인 없이 확장을 눌러 볼 수 있다. 사이드 패널의 "연습 화면" 단추나, 툴바의 eatbid 단추를 오른쪽
클릭한 메뉴의 "연습 화면"으로 연다. 우리 사이트(Web)에는 두지 않는다(eaT를 흉내 낸 화면을 우리 도메인에 공개하지 않는다).

연습 화면은 공고번호 글자, 입찰금액 칸, 입찰 단추 자리의 구조만 흉내 낸다. eaT 원본 화면 코드·로고는 넣지 않았고
(원본 사본은 저장소 밖 `F:\eatbid-local\eat-capture`), 입찰 단추 id도 eaT의 진짜 이름을 쓰지 않는다. 연습 화면도 확장
산출물이라 금지 검사를 똑같이 받기 때문이다. 금액 넣기·복사 단추는 #271이 패널에 더하면 여기서 눌러 볼 수 있다.

## 시험

- `pnpm --filter @eatbid/extension test`: 금지 검사의 음성 시험과 단위 시험, 타입 검사.
- `pnpm --filter @eatbid/extension test:e2e`: 확장을 깐 Chromium으로 연습 화면을 연다. 하나는 확장 안 주소로,
  하나는 같은 파일을 `fake-eat/serve.mjs`가 127.0.0.1에서 내주는 주소로 연다(eaT 화면에 들어가는 content script는
  `chrome-extension://` 페이지에 붙지 않아서다). 시험 브라우저는 127.0.0.1 밖의 이름을 풀지 못하고, 밖으로 나간 요청이
  하나라도 있으면 실패한다. 진짜 eaT(`ns.eat.co.kr`)로는 시험하지 않는다.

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
