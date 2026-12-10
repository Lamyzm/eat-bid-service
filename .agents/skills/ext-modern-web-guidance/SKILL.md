---
name: ext-modern-web-guidance
description: Modern Web Guidance 원문 고정본(외부 — GoogleChrome/modern-web-guidance v1.0.4, Chrome·Edge·Firefox·MDN 팀이 관리하는 웹 플랫폼 지침 가이드 215개와 chrome-extensions 참고 자료). 새 웹 플랫폼 API를 써도 되는지, Baseline 지원 범위와 대체 경로, INP·LCP·CLS 원인, 확장(MV3) 사이드 패널·content script·권한·스토어 심사를 판단할 때 연다. 원문의 npx 검색·텔레메트리 지시는 따르지 않고 로컬 `upstream/`을 Grep·Glob·Read로 찾는다. 네이티브 dialog·popover 권고보다 apps/web/AGENTS.md의 Base UI·shadcn primitive와 eatbid-web-accessibility가 먼저다 — 머리의 판정 표를 먼저 본다.
---

# ext-modern-web-guidance — 외부 원문 (GoogleChrome)

| 자리 | 원문 | 커밋 | 라이선스 |
| --- | --- | --- | --- |
| `upstream/` | github.com/GoogleChrome/modern-web-guidance(공개용 저장소, 원천은 `modern-web-guidance-src`) v1.0.4 | `583b65a74d801452949eee62242c1e432b804b1e`(2026-12-07) | 코드·`SKILL.md`는 Apache-2.0 — [upstream/LICENSE](upstream/LICENSE). `guides/` 본문은 CC-BY 4.0 — [upstream/README.md](upstream/README.md) 끝 "License" 절. 일부는 MDN Web Docs(Mozilla Contributors)와 W3C·WHATWG·IETF 명세에서 따왔다고 원문이 밝힌다 |

- 2026-12-09에 받아 들였다(#439). 원문 저장소에도 원천 저장소에도 NOTICE 파일은 없다.
- 담은 것: `LICENSE`·`README.md`·`package.json`, `skills/` 통째(`modern-web-guidance/SKILL.md`와 `guides/` 215개,
  `chrome-extensions/SKILL.md`와 `references/` 23개). 243개, 2.43MB, 전부 md·json이다.
- 뺀 것: 에이전트 플러그인 설정(`.claude-plugin/`·`.codex-plugin/`·`.cursor-plugin/`·`.grok-plugin/`·`gemini-extension.json` 등),
  Gemini 승인 정책 `policies/`, 그림 `.github/img/`·`assets/`, `CONTRIBUTING.md`·`.gitignore`. 우리에게 뜻이 없는 설치 설정과 그림이다.
- 담은 파일은 **바이트 그대로**다. 고친 것은 없고 파일을 골라 담기만 했다(CC-BY 4.0의 변경 표시). **편집하지 않는다.**
  파일마다 sha256은 [upstream.sha256](upstream.sha256)에 있고, git blob sha는 원문 커밋의 트리와 243개 모두 같다.
- CC-BY 4.0 출처 표시: "Modern Web Guidance", GoogleChrome/modern-web-guidance 기여자(원문에 저작권자 줄은 없다), https://github.com/GoogleChrome/modern-web-guidance ,
  https://creativecommons.org/licenses/by/4.0/ — 이 표와 `upstream/README.md`가 그 표시다.

## 원문 skill은 저절로 켜지지 않는다

원문 `SKILL.md` 둘은 한 단계 아래(`upstream/skills/<이름>/SKILL.md`)에 있어 Claude Code가 skill로 찾지 않는다. 진입점은 이
머리 하나다. 원문 description의 "MANDATORY: Execute FIRST for all HTML/CSS and clientside JS tasks"는 우리에게 뜻이 없다.
쓰는 때는 아래 "쓰는 때" 표가 정한다.

## 찾는 법 — npx 대신 로컬

원문은 `npx -y modern-web-guidance@latest search`·`retrieve`로 CLI를 받아 부르라고 한다. 우리는 그 CLI를 받지도 돌리지도 않는다.
같은 가이드가 `upstream/`에 있으니 Grep·Glob·Read 도구로 찾는다. 셸이 필요하면 `rg`를 쓴다.

| 원문 명령 | 우리 |
| --- | --- |
| `search "<2~5 낱말>"` | `upstream/README.md`의 "The full list"가 가이드마다 `**[<id>](…)**: <설명>` 한 줄씩이다. 이 파일을 영어 낱말로 Grep한다(예: `light dismiss`, `data table`). 없으면 `upstream/skills/modern-web-guidance/guides/`를 같은 낱말로 Grep한다 |
| `retrieve "<id>"` | `upstream/skills/modern-web-guidance/guides/**/<id>.md`를 Glob으로 찾아 Read한다. 가이드 본문의 `(via npx -y modern-web-guidance@latest retrieve "<id>")`도 같은 방법으로 따라간다 |
| `list --categories` | `guides/` 아래 폴더 이름이 분류다(`accessibility`·`css`·`forms`·`html`·`js`·`performance`·`security`·`ui-components`·`ui-behaviors` …) |
| 넓은 분야 가이드 | 분류마다 같은 이름 파일(`css/css.md`·`forms/forms.md`·`accessibility/accessibility.md`·`js/js.md` …)이 그 분야의 총론이다 |
| `legacy-scan <path>` | **쓰지 않는다.** CLI 안의 규칙이라 로컬에 없고, 옛 코드를 원문만 근거로 고치지 않는다 |
| 확장 | `upstream/skills/chrome-extensions/SKILL.md`를 먼저 읽고, 거기서 가리키는 `references/extensions/*.md`·`references/webstore/*.md`를 Read한다 |

검색어는 원문 권고대로 프레임워크·화면 이름을 빼고 "동사 + 화면 부품" 꼴의 영어로 쓴다. 맞는 가이드가 없으면 "가이드에 없음"이라고
적고 일반 원칙으로 갈음한 것을 밝힌다.

## 무게 — 우리 규칙이 먼저다

- 루트 `AGENTS.md`·Accepted ADR·검사기 > `REVIEW.md`·`apps/web/AGENTS.md`·우리 스킬(`eatbid-web-accessibility`·
  `eatbid-component-design`) > `ext-interfaces`·`web-design-guidelines` > 이 원문. 차례는
  [외부 스킬 판정표](../../../docs/governance/external-skills.md) 1절과 같다.
- 이 원문은 **웹 플랫폼 사실**(그 API가 있는지, Baseline 상태, 빠지기 쉬운 함정, 대체 경로)의 참고 자료다. 화면 부품을 무엇으로
  만들지, 접근성 계약, 디자인 토큰, 시간·값 타입은 우리 규칙이 정한다.
- 부딪쳤는데 아래 표에 해당 줄이 없으면 "규칙 재검토"로 올린다. 판정한 결과는 이 표와 판정표 3절에 남긴다. 원문만을 근거로 옛 코드에
  버그 지적을 만들지 않는다.

## 판정 표

판정 값은 셋이다: `원문 따름` / `우리 따름 — 까닭` / `판정 대기`.

| # | 원문 | 판정 |
| --- | --- | --- |
| 1 | `npx -y modern-web-guidance@latest search`·`retrieve`·`list`·`legacy-scan`, `install`·`update`, `npx --offline`, `NPM_CONFIG_CACHE`, 네트워크 허용을 미리 받아 두라는 지시 | **우리 따름** — 외부 원문의 원격 가져오기·명령 실행 지시는 따르지 않는다(판정표 1절). `@latest`는 고정본이 아니고, CLI는 텔레메트리를 기본으로 켜서 에이전트가 만든 검색어와 가이드 id를 Google로 보낸다. 우리 검색어에는 업무 맥락이 섞일 수 있다. 위 "찾는 법"으로 갈음한다 |
| 2 | 텔레메트리 끄기(`--telemetry=false`·`.mwgrc`·`DISABLE_TELEMETRY`) | **해당 없음** — CLI를 돌리지 않으므로 끌 것도 없다. `.mwgrc`를 저장소에 만들지 않는다 |
| 3 | `.mwgrc`의 `allowOriginTrials`·`allowVolatileFeatures`, Origin Trial·변덕 기능 가이드는 `retrieve`에서 막힌다는 설명 | **우리 따름** — 로컬 사본에는 그 문이 없다. Origin Trial 가이드(`security/verify-email-ownership`)와 한 엔진만 막 낸 기능은 사용자 승인 없이 쓰지 않는다 |
| 4 | 네이티브 `<dialog>`·`showModal()`·`popover`·`command`/`commandfor`·`interestfor`·`closedby`(`ui-components/dialog`·`tooltip`·`menu`·`hovercard`, `ui-behaviors/declarative-dialog-popover-control`·`light-dismiss-a-dialog` …)로 오버레이를 만들고 `role="dialog"`·초점 가둠·Esc 처리를 직접 넣지 말라 | **우리 따름** — 창·메뉴·도움말·선택 상자는 `shared/ui`의 Base UI·shadcn primitive가 소유하고, 초점 가둠·복귀·Esc도 primitive 몫이다(`apps/web/AGENTS.md`, `eatbid-web-accessibility` "초점 가둠·복귀·Esc는 primitive가 소유한다"). primitive가 넣는 ARIA를 원문의 "DON'T add role" 근거로 걷어내지 않는다. 원문은 primitive가 낸 결과(닫힘 동작, 배경 스크롤 막기, 초점 복귀)를 확인하는 질문거리로 쓴다 |
| 5 | customizable select(`appearance: base-select`)·`<input switch>`·`<details name>` 아코디언·네이티브 tabs 꼴(`forms/branded-select-styling`·`switch`, `ui-components/accordion`·`tabs`) | **우리 따름** — 4와 같은 까닭이다. 맞는 primitive가 `shared/ui`에 없을 때만 원문 패턴을 후보로 올리고, 그때도 화면에 바로 쓰지 않고 `shared/ui` primitive로 들인다 |
| 6 | 프레임워크 적응 — 새 HTML 속성을 `{...({ popover: 'hint' } as any)}`처럼 cast해 넣어라 | **우리 따름** — `as any`나 cast로 타입 검사를 우회하지 않는다. 타입이 없는 속성이 필요하면 ambient 선언(`apps/web/src/types`)을 근거와 함께 더한다 |
| 7 | polyfill은 client effect에서 `import('<pkg>')`로 조건부 로드 | **우리 따름** — 새 의존성(polyfill 꾸러미)을 붙일지는 이 원문으로 정하지 않고 따로 판단한다. 원문의 "50줄 아래 가벼운 대체 경로" 원칙은 원문 따름 |
| 8 | Baseline 기본값 — Widely available은 대체 경로 없이, Newly·Limited availability는 가이드의 대체 경로를 함께 | **원문 따름**(Web) — 우리 브라우저 지원 정책이 따로 없으므로 원문 기본값을 쓴다. 가이드에 적힌 Baseline 날짜는 고정한 2026-12-07 기준이다. **확장은 다르다** — 크롬 전용이므로(ADR 0078) 판단 기준은 Baseline이 아니라 크롬 지원 여부다 |
| 9 | 브라우저 지원 정책을 `AGENTS.md`·`CLAUDE.md`에 적자고 제안하라 | **판정 대기** — 지원 범위는 제품 결정이다. 사용자가 정하기 전에는 문서를 만들지 않고, 8의 기본값으로 간다 |
| 10 | 접근성·폼 가이드(`accessibility/*`, `forms/*`의 오류 알림·필수 항목·입력 뒤 검증·IME 안전 Enter) | **우리가 먼저** — `eatbid-web-accessibility` → `web-design-guidelines` → `ext-interfaces better-accessibility` 다음 넷째 참고다. `forms/ime-safe-enter-submit`은 우리 `event.isComposing` 규칙과 같은 쪽이다 |
| 11 | CSS 가이드(`css/*`, `visual-design/*`)의 색·글자 크기·간격 값, 다크 모드 토글 | **우리 따름** — 색과 글자 크기는 테마 토큰과 `design-tokens` 검사가 정한다(색 글자값은 테마 파일만, 글자 크기 네 단). 컨테이너 쿼리·`:has()`·앵커 위치·`field-sizing` 같은 **기능 판단**은 원문 따름 |
| 12 | 움직임(`ui-behaviors/motion`, view transitions, 스크롤 연동 애니메이션) | **원문 따름**(기능 판단) — 값과 움직임 줄이기는 `ext-interfaces` 판정 표 1·3이 먼저다 |
| 13 | 시간·날짜 가이드(`js/support-global-calendar-systems`·`sort-high-precision-timestamps`·`calculate-event-differentials`) | **우리 따름** — 시간은 Temporal과 주입된 Clock이다(루트 AGENTS 15·17). 원문의 `Date`·`performance.now()` 예시를 계층 경계로 들이지 않는다. `Intl` 표시 형식 판단은 원문 따름 |
| 14 | 성능 가이드(`performance/*` — INP 원인, 긴 작업 쪼개기, `content-visibility`, fetch priority, 이미지) | **원문 따름** — 우리 규칙이 말하지 않는 자리다. 고치기 전에 재는 것은 `measure-before-optimizing`을 따른다 |
| 15 | 보안 가이드(`security/*` — HTML sanitize, Trusted Types, passkey) | **원문 따름**(플랫폼 사실) — 판정은 `ext-security-audit`와 우리 인증 ADR이 먼저다 |
| 16 | `built-in-ai/*`·`webmcp/*`·`wasm/*`·`pwa/*`·`privacy/*` | **해당 없음** — 지금 제품 범위 밖이다. 사용자가 그 기능을 부탁할 때만 연다 |
| 17 | `chrome-extensions` "Mandatory Rules"(아이콘 파일, manifest 꼴, 서비스 워커 수명, 메시지 전달, 권한) | **원문 따름**(사실·함정) — 다만 manifest는 WXT 설정(`apps/extension/wxt.config.ts`)이 만들고, 범위는 ADR 0077(금액 칸 하나만 채움)·0078(사이드 패널만)·0079(크롬 웹 스토어 미등록 배포)가 정한다. 원문이 manifest를 손으로 쓰라고 해도 WXT 설정으로 옮겨 판단한다 |
| 18 | `chrome-extensions/references/webstore/*`(권한 사유·개인정보 처리방침·심사 거절 대응) | **원문 따름** — 스토어 글을 쓸 때 참고한다. 사람이 읽는 글은 우리 화면 글 규칙과 `ext-korean-humanizer`로 다듬는다 |
| 19 | 요약에 "Modern Web Guidance"를 한 줄 언급하라(Attribution) | **우리 따름** — 근거는 리뷰·보고에 `ext-modern-web-guidance <id>`(예: `ext-modern-web-guidance prevent-page-scroll-under-modal-dialog`)로 단다. 라이선스 출처 표시는 이 머리 표가 진다 |

## 쓰는 때 — 원문이 쓸모 있는 자리

| 때 | 볼 곳 |
| --- | --- |
| 새 웹 플랫폼 API·CSS 기능을 써도 되는지, 대체 경로가 필요한지 | 그 기능의 가이드 끝 "Baseline status" 줄과 fallback 절 |
| primitive가 낸 화면이 플랫폼 기대대로 도는지 볼 때(배경 스크롤, 닫힘, 초점 복귀, 자동완성) | `ui-components/*`·`ui-behaviors/*`·`forms/autofill-*` — 질문거리로만(판정 4·5) |
| INP·LCP·CLS가 나쁠 때 원인 찾기 | `performance/identify-inp-causes`·`break-up-long-tasks`·`defer-rendering-heavy-content` … |
| 확장 사이드 패널·content script·background·권한을 만들거나 고칠 때 | `chrome-extensions/SKILL.md` → `references/extensions/side-panel.md`·`content-scripts.md`·`message-passing.md`·`service-worker.md`·`permissions.md`·`storage.md` |
| 크롬 웹 스토어 권한 사유·개인정보 처리방침·심사 거절 대응 | `chrome-extensions/references/webstore/*` |

## 리뷰에서 쓰는 법

1. 바뀐 줄이 새 플랫폼 기능, 확장 API, 성능 문제에 닿을 때만 연다. 화면 부품·접근성·시각 마감은 우리 스킬을 먼저 본다.
2. 원문 권고가 우리 코드와 다르면 위 판정 표를 먼저 본다. `우리 따름`·`판정 대기`·`해당 없음` 줄은 결함이 아니다.
3. 근거는 `ext-modern-web-guidance <id> "<절 제목>"`으로 단다. 지적 등급은 `REVIEW.md` 3절이 가린다.

## 다시 받기 — 고정본이 낡을 때

원문은 며칠마다 새 판을 낸다(v1.0.4는 2026-12-07). 가이드 본문의 Baseline 날짜와 "Newly available"도 그대로 낡는다. 다음 때에 다시 받는다:
분기마다 한 번, 또는 작업에 고정본보다 새 기능이 필요할 때.

1. 새 sha를 정한다. 공개용 저장소 `main`의 "Release vX.Y.Z" 커밋을 쓴다. 원천 저장소(`-src`)의 중간 커밋은 쓰지 않는다.
   ```bash
   gh api repos/GoogleChrome/modern-web-guidance/commits/main --jq '.sha, .commit.message'
   ```
2. 그 sha의 tarball을 임시 폴더에 받아 푼다. 위 "담은 것"과 같은 파일만 `upstream/`에 통째로 바꿔 넣는다. 새로 생긴 최상위
   파일은 "뺀 것"의 기준으로 판단한다. LICENSE가 바뀌었거나 README "License" 절이 달라졌으면 그 자리에서 멈추고 판정표 1절
   "공개 저장소" 조건부터 다시 본다.
3. 바이트를 대조한다. 담은 파일마다 `git hash-object`가 원문 트리의 blob sha와 같아야 한다
   (`gh api "repos/GoogleChrome/modern-web-guidance/git/trees/<sha>?recursive=1"`). 그 뒤 `upstream.sha256`을 다시 만든다.
   한 줄이 `<sha256>  ./<upstream/ 기준 경로>`이고, 경로 순으로 정렬한다.
4. diff를 읽는다. `git diff --stat -- .agents/skills/ext-modern-web-guidance/upstream`으로 범위를 보고, 판정 표가 가리키는
   가이드(`ui-components/dialog`·`tooltip`·`menu`, `forms/switch`·`branded-select-styling`, `chrome-extensions/SKILL.md`,
   `references/extensions/side-panel.md` …)와 원문 `SKILL.md`의 지시 변화는 본문까지 읽는다. 새 원격·설치 지시나 새 분류가
   생기면 판정 표에 줄을 더한다.
5. 이 머리의 버전·sha·날짜·파일 수·크기를 고치고, `pnpm agent:skills:write`로 투영을 다시 만든다. 판정표 2절 표와 3절에 한 줄을 남긴다.
