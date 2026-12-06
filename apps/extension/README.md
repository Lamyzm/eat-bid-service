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

## 시험

- `pnpm --filter @eatbid/extension test`: 금지 검사의 음성 시험과 단위 시험, 타입 검사.
- `pnpm --filter @eatbid/extension test:e2e`: 확장을 깐 Chromium으로 `fake-eat/`의 가짜 eaT를 연다. 시험 중
  localhost가 아닌 주소로 가는 요청은 모두 막고 실패로 센다. 진짜 eaT(`ns.eat.co.kr`)로는 시험하지 않는다.

가짜 eaT는 공고번호 글자, 입찰금액 칸, 입찰 단추 자리의 구조만 흉내 낸다. eaT 원본 화면 코드와 로고는 저장소에
넣지 않는다(원본 사본은 저장소 밖 `F:\eatbid-local\eat-capture`).

## 설치

`build`가 `.output/eatbid-extension-<버전>-chrome.zip`을 만든다. 압축을 풀고 크롬 `chrome://extensions`에서
개발자 모드 → "압축해제된 확장 프로그램을 로드합니다"로 그 폴더를 고른다.
