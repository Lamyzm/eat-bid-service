# 0126 — Web의 지원 브라우저 하한은 Windows 8의 마지막 Chrome 109다. 모자란 ES2023 메서드는 core-js로 메우고, 더 새 내장 API는 typecheck가 막는다

- Status: Accepted
- Date: 2026-12-18
- Supersedes: 없음
- 관련 작업: [#1105](https://github.com/Lamyzm/eat-bid-service/issues/1105)
- 관련 결정: [ADR 0042](0042-legacy-ledger-retirement-and-changed-scope-checks.md)(예외 목록 없음),
  [ADR 0078](0078-browser-extension-as-fourth-deployable.md)(확장은 사이드 패널)

## Context

업체 가(핵심 고객)의 노트북은 Windows 8이고 Chrome이 109.0.5414.168이다. Google은 Chrome 110부터 Windows 7·8·8.1을 지원하지 않으므로
그 노트북에 설치할 수 있는 Chrome·Edge는 109가 마지막이다. 2026-12-18에 그 노트북에서 랜딩만 열리고 로그인 화면부터 "문제가 생겼어요"가 떴다.

재현(Chromium 109.0.5414.46과 110·111·114·159 비교, 기록은 #1105)으로 확인한 사실은 다음과 같다.

1. 원인은 `Array.prototype.toSorted` 하나다(Chrome 110부터 있음). `packages/contracts`의 operation 정의가 모듈 평가 때 부르므로, API를
   쓰는 화면 전부가 하이드레이션 전에 죽는다. 그래서 운영 서버 기록에 그 노트북의 `/api` 요청이 한 건도 없다.
2. TLS(GlobalSign Root CA로 이어짐)와 CSS(`color-mix`·`@property`는 `@supports` 대체값이 있음)는 원인이 아니다. 번들 문법도 109가 읽는다.
3. web 소스에서 109가 모르는 ECMAScript 내장 API는 ES2023의 change-array-by-copy 메서드(`toSorted` 48파일, `toReversed` 3파일)뿐이다.
4. Next.js 16의 기본 대상은 Chrome 111+다. Next·SWC는 문법만 낮추고 메서드 polyfill은 넣지 않는다. Next는 직접 넣을 polyfill의 자리로
   `instrumentation-client`를 안내한다. 이 파일은 하이드레이션 전에 동기로 실행된다.
5. CI의 web 타입 검사(`next build`)는 시험 파일 때문에 `@types/bun` 전역을 함께 읽는다. 그래서 `lib`을 낮춰도 `Promise.withResolvers`·
   `Array.fromAsync`·`Promise.try` 같은 ES2024+ API는 bun 선언을 통해 통과한다.

## Decision

1. **Web(`apps/web`)의 지원 하한은 Chrome 109(Windows 8·8.1의 마지막 Chrome·Edge)다.** 하한을 올리려면 그 노트북이 OS를 바꿨는지
   먼저 확인하고 이 ADR을 대체한다. 확장은 `chrome.sidePanel` 때문에 Chrome 114가 하한이다(결정 6). Windows 8에서는 확장을 쓸 수 없다.
2. **모자란 메서드는 표준 polyfill로 앱 코드보다 먼저 메운다.** `src/instrumentation-client.ts`의 첫 import가
   `src/shared/lib/browser-floor-polyfills.ts`다. 이 모듈은 core-js 개별 모듈로 ES2023 change-array-by-copy(`toSorted`·`toReversed`·
   `toSpliced`·`with`와 TypedArray 판)만 넣는다. core-js 모듈은 메서드가 이미 있는 브라우저에서 아무것도 바꾸지 않는다. 코드 51파일을
   `[...x].sort()`로 바꾸지 않은 까닭은 표준 메서드를 쓰는 습관과 싸우게 되고, 하한을 올릴 때 polyfill 파일 하나만 지우면 되기 때문이다.
3. **하한을 typecheck로 지킨다.** `apps/web/tsconfig.json`의 `lib`은 `es2023`이다(전에는 `esnext`). 109가 아는 ES2022에 polyfill한
   ES2023 메서드를 더하면 ES2023 전부가 된다. bun 전역이 새는 것은 `tsconfig.browser-floor.json`(src만, `types: ["node"]`)을 쓰는
   `pnpm --filter @eatbid/web typecheck:browser-floor`가 막는다. 이 검사는 `architecture:check`의 `web-browser-floor`로 PR마다 돈다.
   예외 목록은 두지 않는다. 시험 파일도 같은 `lib`을 따른다.
4. 공유 패키지 가운데 브라우저로 가는 `@eatbid/contracts`는 이미 `lib: ["ES2023", "DOM"]`이고, `@eatbid/domain`·`@eatbid/state-words`는
   ES2022 기본 lib이라 이 하한 안에 있다. web은 이 패키지들을 `dist` 선언으로 읽으므로 각 패키지의 `lib`이 그 패키지의 문이다.

5. **하한보다 오래된 브라우저에는 깨진 화면 대신 안내 한 장을 띄운다(#1115).** root layout `<head>`의 첫 사용자 ES5 inline script(`shell/site/old-browser-guard.ts`)가 번들이 실제로 쓰는 내장 기능(`structuredClone`·`Array.prototype.findLast`·`at`·`Object.hasOwn`)을 묻고, 없으면 남은 받기를 멈추고 문서를 안내로 바꾼다. 판정에 user agent 문자열을 쓰지 않는다. React 19가 stylesheet와 async 번들 script를 사용자 head 자식보다 앞으로 끌어올리므로 이 script는 문서 맨 앞이 아니다. 그래서 번들이 캐시에서 먼저 돌 수 있는 재방문도 실제 옛 크롬으로 확인한다. 브라우저 이름은 안내 문장과 할 일(크롬이면 크롬 업데이트, 아니면 브라우저 업데이트)을 고르는 데만 읽는다. 이 기능들은 Chrome 98에서 다 갖춰지므로 98~108은 안내 없이 열린다. 그 판들은 시험하지 않았다.
6. **확장의 하한은 Chrome 114다.** manifest에 `minimum_chrome_version: "114"`를 두어 스토어가 설치를 막는다. 웹의 내 계정 크롬 확장 줄과 도움말 확장 추가하기는 `navigator.userAgentData`의 Chromium 판(없으면 90 미만으로 본다)이 114 미만이면 추가 단추 대신 할 일을 보인다. Windows 7·8에서는 크롬이 109에서 멈춰 업데이트가 막다른 길이므로, 높은 엔트로피 힌트 `platformVersion`(Windows 7·8·8.1은 `0.x`)으로 그 OS를 가려 "Windows 10 이상 컴퓨터"만 할 일로 준다. 다른 OS면 크롬 업데이트만, 힌트를 못 받으면 두 할 일을 함께 보인다. OS 판을 기다리는 동안은 뼈대를 두어 줄이 바뀌며 흔들리지 않게 한다. 파이어폭스·사파리·휴대폰은 Client Hints가 없으므로 이 판정 전에 브라우저 갈래로 거른다.

## Consequences

- 109 노트북에서 로그인 화면과 로그인 뒤 화면이 열린다. 하한 바깥 ES 내장 API(`Object.groupBy`·`Set.prototype.union`·
  `Promise.withResolvers`·`Iterator` helpers·`Intl.DurationFormat` 등)는 PR에서 타입 오류로 멈춘다. 꼭 필요하면 polyfill 모듈에 core-js
  개별 모듈을 더하고 `lib`을 함께 올린다.
- 막지 못하는 것: DOM·Web API(TypeScript `dom` lib은 최신 브라우저 기준이다), CSS 새 문법, 의존성 패키지 내부 코드, Next·React가 앞으로
  요구할 새 API. 이것들은 Next 16·React 19의 공식 기준(Chrome 111+)을 따르므로 의존성을 올릴 때 다시 깨질 수 있다. 그때는 Chromium 109
  smoke(Playwright의 109 빌드로 주요 화면 열기)를 CI에 더하는 것을 먼저 검토한다.
- polyfill이 모든 방문자에게 실린다. core-js 모듈 일곱 개라 작고, Next가 안내한 대로 정적 import여야 하이드레이션 전에 적용된다.
