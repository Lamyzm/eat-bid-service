---
name: ext-impeccable
description: Impeccable 원문 고정본(외부 — pbakaus/impeccable, 명령 24개·검사 규칙 63개·서브에이전트 5개). eatbid Web 화면이 AI가 만든 티가 나는지, 대비·초점·넘침 같은 결함이 있는지 띄운 화면에서 검사할 때(`detect <주소>`), 화면을 점수로 비평하거나(`critique`) 기술 점검할 때(`audit`), 사용자가 polish·harden·typeset·layout·distill·clarify·live 같은 Impeccable 명령 이름을 말할 때 연다. 머리의 판정 표와 "명령을 부르는 법"을 먼저 읽는다. 색·글꼴·펼침판은 바꾸지 않는다.
---

# ext-impeccable — 외부 원문 (Paul Bakaus)

| 항목 | 값 |
| --- | --- |
| 원문 | github.com/pbakaus/impeccable 태그 `skill-v4.13.22`, 커밋 `0e1a11e3f501388468b5d9949534f95a45dbb554`(2026-12-27) |
| 라이선스 | Apache-2.0 — [upstream/LICENSE](upstream/LICENSE), Copyright 2025 Paul Bakaus. [upstream/NOTICE.md](upstream/NOTICE.md)가 `reference/ios.md`·`reference/android.md`의 출처(ehmo `platform-design-skills`, MIT)를 밝힌다 |
| 담은 것 | 원문 저장소의 Claude Code용 묶음 `.claude/` **전부**(68개)와 뿌리의 `LICENSE`·`NOTICE.md`. 합쳐 70개, 약 2.3 MB. 뺀 파일은 없다 |
| 자리 | `.claude/`의 점만 떼어 `upstream/`에 둔다. `upstream/skills/impeccable/`(본문·`reference/`·`scripts/`), `upstream/agents/`(서브에이전트 5개), `upstream/settings.json`(훅 설정 견본) |
| 엔진 | 실행 파일 0.1.57(`scripts/VERSION`). 저장소에는 넣지 않고, 처음 부를 때 원문 스크립트가 공식 릴리스에서 `~/.impeccable/bin/`으로 받는다 |

- 파일별 sha256은 [upstream.sha256](upstream.sha256)에 있다. 70개 모두 `git hash-object` 값이 원문 커밋의 blob과 같은 것을 확인했다(#1514).
- **편집하지 않는다.** 원문 `scripts/impeccable.cmd`는 저장소 안에서는 LF이고 꺼낼 때 CRLF다. cmd.exe가 배치 파일을 바이트 위치로 읽어서
  원문 저장소가 그렇게 정했고, 우리 `.gitattributes`도 두 자리(`.agents`·`.claude`)에 같은 설정을 둔다. `scripts/impeccable`은 실행 권한이 있다.
- `scripts/modern-screenshot.umd.js`는 다른 사람이 만든 묶음(`modern-screenshot`)인데 원문 파일과 NOTICE에 라이선스 표시가 없다. 원문이
  담은 그대로 두고, 따로 꺼내 쓰지 않는다.
- Codex용 묶음(`.agents/`)은 들이지 않았다. 스크립트와 자료는 같고, 다른 것은 경로 글자, 명령 앞 글자(`$impeccable`), 서브에이전트를 부르는
  꼴(`.codex/agents/*.toml`)뿐이다. Codex도 이 폴더의 `.agents/` 정본을 읽는다.

## 명령을 부르는 법

원문 글에 나오는 경로는 폴더 이름이 다르다. **원문의 `.claude/skills/impeccable/`은 `.claude/skills/ext-impeccable/upstream/skills/impeccable/`로 읽는다.**
원문 `SKILL.md`가 "스킬 폴더를 기준으로 모든 경로를 푼다"고 정해 두어서, 폴더 이름만 바꾸면 그대로 돈다. 엔진이 찍어 주는 다음 명령도 이 경로로 나온다.

```bash
I=.claude/skills/ext-impeccable/upstream/skills/impeccable/scripts/impeccable   # Codex는 .agents/… 정본, sh가 없는 Windows는 impeccable.cmd
"$I" --version </dev/null
"$I" context --target apps/web </dev/null          # 원문 Setup 1. 세션에 한 번
"$I" detect --list-rules </dev/null                # 규칙 63개
"$I" detect --json apps/web/src </dev/null         # 소스 검사
"$I" detect --json --viewport 1366x768 http://127.0.0.1:<포트>/home </dev/null   # 띄운 화면 검사
```

- 저장소 뿌리에서 부른다. 표준 입력을 기다리는 명령이 있어 늘 `</dev/null`을 붙이고, 화면 검사에는 `timeout`을 준다.
- 사용자가 `/impeccable <명령>`이나 `critique 해 줘`처럼 말하면 이 머리를 읽은 뒤 `upstream/skills/impeccable/SKILL.md`와 그 명령의
  `reference/<명령>.md`를 열어 따른다. 아래 표에 줄이 있으면 표가 먼저다. 원문 `SKILL.md`는 한 단계 아래에 있어 Claude Code가 스킬로 찾지 않는다.
- 검사 결과의 종료 코드는 지적이 있으면 2다. 실패가 아니다.
- 화면 검사는 로컬 fixture 서버에만 한다. 운영 주소에는 돌리지 않는다.

### 엔진이 하는 일 — 읽고 돌려 본 것

- **내려받기**: `$IMPECCABLE_BIN` → `~/.impeccable/bin/` → GitHub 릴리스 차례로 찾는다. 받은 파일은 저장소에 든 `scripts/engine-checksums.txt`와
  대조하고, 다르면 돌리지 않고 `checksum mismatch`로 끝난다(글자를 바꿔 확인). 처음 받는 데 4~5초 걸렸다.
- **네트워크**: 갱신 확인(impeccable.style), 사용 정보, `roll`·`concept-seed`의 시안 목록, 로그인한 계정의 보고서 올리기, `font-fetch`(Google Fonts),
  이미지 만들기(OpenAI)가 있다. 저장소의 [`.impeccable/config.json`](../../../.impeccable/config.json)이 사용 정보와 갱신 확인을 끈다. 이 설정이 있으면
  첫 실행 질문(`USAGE_QUESTION_FIRST`)이 나오지 않고 `apps/web`에서 불러도 이어받는다. 나머지는 그 명령을 부르거나 로그인할 때만 나간다.
- **쓰는 자리**: `critique`·`audit` 보고서와 화면 사진이 `.impeccable/`과 `apps/web/.impeccable/`에 남는다. 시험 화면의 이름이 섞일 수 있어
  `.gitignore`가 설정 파일만 남기고 막는다. PR에는 결과를 글로 옮긴다.
  `~/.impeccable/`에는 엔진 말고도 브라우저 잠금 파일과 훅 기록이 남는다. 지워도 되는 파일이고, 엔진까지 지우면 다음에 다시 받는다.

## 규칙의 예외 — 엔진 실행만 허락한다

[외부 스킬 판정표](../../../docs/governance/external-skills.md) 1절은 외부 원문의 명령 실행·원격 가져오기 지시를 따르지 않는다고 정한다. 이 스킬은
엔진이 없으면 검사도 명령도 돌지 않으므로, 사장님 지시(2026-12-30, #1514)로 **커밋에 고정한 스크립트가 체크섬을 확인한 엔진을 받아 로컬에서 돌리는
것만** 예외로 둔다. 다음은 그대로 막는다.

| 부르지 않는 것 | 까닭 |
| --- | --- |
| `hooks on`·`hooks reset`, `upstream/settings.json`을 우리 설정에 합치기 | 아래 "훅" 판정. 켜는 일은 이 저장소의 PR로만 한다 |
| `pin`·`unpin` | `.claude/skills/`에 새 폴더를 쓴다. 그 폴더는 `pnpm agent:skills:write`가 만드는 투영이라 `agent:skills:check`가 막는다 |
| `login`·`designer`, 계정에 보고서 올리기 | 외부 계정이다. 사용자가 직접 말할 때만 |
| `telemetry on`, `npx impeccable …`, 갱신 명령 | 1절 그대로다. 새 판은 아래 "다시 받기"로 들인다 |
| 크롬 확장·VS Code 확장 설치 안내 | 1절 그대로다 |

## 판정 표

판정 값은 `원문 따름` / `우리 따름 — 까닭` / `판정 대기` / `해당 없음`이다. 원문은 "주어진 디자인이 먼저"(`SKILL.md` **The brief wins**,
`craft-floor.md` 첫 줄)라고 적어, 확정된 디자인을 지키는 것은 원문과도 맞는다.

| # | 원문 | 판정 |
| --- | --- | --- |
| 1 | 움직임 줄이기 대체 경로를 요구 — `audit.md` 1절, `animate.md`, `agents/impeccable-motion-reviewer.md` | **우리 따름** — 사장님 결정 2026-12-12, `prefers-reduced-motion`을 따르지 않는다(`ext-interfaces` 판정 1, #863). 이 항목으로 감점하거나 지적하지 않는다 |
| 2 | `DESIGN.md`·`PRODUCT.md`를 디자인과 제품의 정본으로 읽기 — `SKILL.md` Setup, `document.md`, `init.md` | **우리 따름** — 값은 `apps/web/src/styles/themes/eatbid.css`, 화면 문법은 [`screen-system.md`](../../../docs/product/screen-system.md), 화면 글은 [`ui-words.md`](../../../docs/product/ui-words.md), 확정 디자인은 [PDR-0038](../../../docs/product/decisions/0038-expand-board-screens.md)이 정본이다. `docs/DESIGN.md`에 있던 2026-08 옛 디자인을 `live`가 정본으로 읽어서 `docs/archive/`로 옮겼다. `context`가 `NO_PRODUCT_MD`를 알려도 `init`을 하지 않고 위 정본을 읽는다. 두 파일을 새로 만드는 것은 사장님 확인 뒤에 한다 |
| 3 | 새 디자인 세계 고르기 — `new-work*.md`, `SKILL.md` **Looks before code**, `bolder`·`colorize`·`overdrive` | **우리 따름** — 색·글꼴·펼침판 콘셉트·메뉴는 확정이다. 새 화면은 우리 절차(참고 조사 → 시안 Artifact → 사장님이 고름)로 만든다. 이 명령들은 사장님이 이름을 대고 부탁할 때만 쓴다 |
| 4 | 큰 숫자 + 작은 이름표 + 보조 숫자(`craft-floor.md` "Hero-metric template"), 같은 크기 카드의 격자, 채도 높은 색을 넓게 쓰지 않기(`operate.md` Color) | **우리 따름** — PDR-0038 결정 1이 "칸마다 숫자 하나와 그림 하나"를, screen-system 9.3이 칸 색의 뜻 넷을 정했다. 같은 까닭의 지적은 "우리 결정과 부딪침"으로 적는다 |
| 5 | 고정된 글자 크기(`operate.md` **Fixed rem scale, not fluid**), 본문 16px 바닥(`typeset.md`), 자간 −0.04em 바닥(`craft-floor.md`) | **우리 따름** — PDR-0038 결정 5(큰 창에서 글자와 그림을 함께 키움), screen-system 9.3(표 13px·본문 14px). 칸 숫자 자간 −0.045em은 확정 시안의 값이다 |
| 6 | 움직임은 blur·clip-path·그림자까지 쓴다 — `craft-floor.md` Motion, `optimize.md` | **우리 따름** — screen-system 9.4와 `styles/tokens/motion.css`(transform·opacity, 70·110·150·240·440ms). `operate.md`의 "저절로 도는 움직임 금지, 페이지를 여는 연출 금지"는 우리와 같다 |
| 7 | 글자 대비 4.5:1·큰 글자 3:1, 색 바탕 위 보조 글자는 그 색에서 — `craft-floor.md` Contrast | **원문 따름** |
| 8 | 누르는 것마다 기본·hover·초점·눌림·꺼짐·불러옴·오류 — `operate.md` Components | **원문 따름** — 초점 표시는 WCAG 2.4.7이다. Tailwind v4에서 `outline-none`과 `focus-visible:outline-2`를 함께 쓰면 초점이 보이지 않는다(#1414·#1497) |
| 9 | 누를 것 44px, 적어도 24px — `audit.md` 4절 | **원문 따름** — 휴대폰(390px)은 44px, PC 조건 칩은 screen-system 9.3의 28px. 24px 아래는 결함이다 |
| 10 | 화면을 덮는 창은 마지막 수단 — `craft-floor.md`, `operate.md` | **원문 따름** — PDR-0038 결정 1과 같다 |
| 11 | 눈썹 글(kicker), 01/02/03 번호, 한쪽 막대, 그라데이션 글자, 딱딱한 그림자, 이모지 아이콘 거절 — `craft-floor.md` Refuse | **원문 따름** — 검사 규칙이 잡는다. 들인 날 우리 소스에서 0건이다 |
| 12 | 화면 글 고치기 — `clarify.md` | **우리 따름** — 낱말과 문장 근거는 `ui-words.md`와 `ext-korean-humanizer`가 정한다. "실패는 무엇이·왜·어떻게 되돌리나", "빈 상태는 처음·결과 없음·걸러짐·실패를 구별"은 원문을 질문거리로 쓴다 |
| 13 | 보고 꼴 — 영어, 이모지, `AskUserQuestion`, 화면 글을 영어로 인용 | **우리 따름** — 보고는 한국어로 쓴다. 점수표(critique 40점, audit 20점)와 P0~P3은 원문 그대로 옮긴다. 사장님에게 묻는 일은 하던 방식대로 한다 |
| 14 | `critique`·`audit`의 등급이 병합을 막는가 | **우리 따름** — 병합 판정은 CI, 리뷰 계약은 [`REVIEW.md`](../../../REVIEW.md) 하나다(AGENTS 22). 검사기 0건도 통과 증거가 아니다 |
| 15 | 여러 언어·RTL — `harden.md`, `audit.md` RTL 절 | **해당 없음** — 한국어만 쓴다. 긴 이름·넘침·끊긴 연결·두 번 누름은 원문을 따른다 |
| 16 | 빈 화면 그림과 축하 연출 — `onboard.md`, `delight.md` | **우리 따름** — PDR-0038 결정 7(그림은 정확한 수치와 함께, 음식 그림 없음), screen-system 9.4 "빈 상태" |
| 17 | 네이티브 앱 — `ios.md`·`android.md`·`adapt.native.md`·`audit.native.md` | **해당 없음** — 웹과 크롬 확장뿐이다 |
| 18 | 이미지 시안과 그림 만들기 — `new-work-comp.md`, `agents/impeccable-asset-producer.md` | **판정 대기** — Codex의 이미지 도구나 OpenAI API key가 있어야 돈다. 들인 날 돌려 보지 못했다 |
| 19 | 토큰 밖 값 찾기(`design-system-*` 규칙 넷) | **판정 대기** — 지금 디자인으로 된 `DESIGN.md`가 있어야 돈다. 초안으로 돌리면 토큰 밖 글자 크기와 반경을 실제로 찾는다. 판정 2가 풀리면 다시 정한다 |

### 규칙 재검토로 올린 것

- **`하한 위`의 파랑.** 낙찰받지 못한 공고인데 화면에서 가장 강한 색이라 좋은 결과로 읽힌다(`critique`가 홈과 결과에서 따로 짚었다).
  [`screen-system.md`](../../../docs/product/screen-system.md) 9.3은 목록의 줄 앞 모양에는 파랑을 쓰지 않는다고 하고, 차트의 내 점은 하한 위면 파랑이라고 해서
  자리마다 다르다. 정해질 때까지 화면은 그대로 둔다.
- **지금 디자인으로 된 `DESIGN.md`를 둘지.** 두면 토큰 밖 값 찾기(판정 19)가 돈다. 정본이 둘이 되지 않게 `eatbid.css`에서 만들어 내는 방법까지 함께 정해야 한다.

## 다른 디자인 스킬과 나눠 쓰는 자리

| 알고 싶은 것 | 여는 스킬 |
| --- | --- |
| 이 화면이 실제로 깨졌나 — 대비, 가려진 글자, 넘침, hover에 밀림, 겹친 카드 | **ext-impeccable** `detect <주소>`. 다른 둘에는 화면을 재는 도구가 없다 |
| 화면 전체가 일을 돕는가 — 위계, 인지 부하, 처음 쓰는 사람, 점수로 전후 비교 | **ext-impeccable** `critique` |
| 값 하나를 얼마로 할까 — 반경 동심원, 그림자, 줄바꿈, 숫자 폭, 누름 | `ext-interfaces`. 두 원문의 값이 다르면 `ext-interfaces`의 판정 표가 먼저다 |
| 새 화면을 짤 때의 질문거리, 차트 고르기 | `ext-ui-ux-pro-max` |
| 화면 글 | `ui-words.md`, `ext-korean-humanizer` |
| 의미 요소·이름·초점 구현 | `eatbid-web-accessibility` |

디자인 리뷰의 스킬 다섯과 PR 게이트(`apps/web/AGENTS.md` "디자인 리뷰")는 그대로다. 이 스킬은 그 리뷰에 붙일 증거를 만든다.

## 화면 PR에서 쓰는 차례

1. 바꾼 화면을 로컬 fixture 서버로 띄운다.
2. `detect --json --viewport 1366x768 <주소>`를 돌린다. 휴대폰을 바꿨으면 `390x844`도 돌린다. 펼침판 칸은 `?open=<칸 id>` 주소로 펼친 상태를 검사한다.
3. 지적마다 화면을 보고 아래 "잘못 잡는 것"과 견준다. 맞는 것만 고친다.
4. 화면 구조를 바꿨으면 `critique`를, 접근성·휴대폰을 바꿨으면 `audit`을 만든 세션이 아닌 서브에이전트에게 맡긴다.

### 잘못 잡는 것 — 들인 날(2026-12-30) 직접 본 것

| 규칙 | 우리 화면에서 나온 것 | 읽는 법 |
| --- | --- | --- |
| `shape-assembled-illustration` | 모두 TanStack 개발 도구의 야자수 단추 | 개발 서버에만 있다. 버린다 |
| `text-occlusion` | 읽기 도구용으로 감춘 표와 제목, 지도 그림 위에 얹은 시도 이름 | 사진에서 글자가 읽히면 버린다 |
| `flat-type-hierarchy` | 홈은 20~51px 숫자를 빼고 14px 제목과 본문만 견줬다. 지역 분석은 표 13px·제목 14px·17px의 촘촘한 단이다 | 홈은 버린다. 업무 화면의 단은 판정 5가 정한 것이다 |
| `low-contrast` 가운데 `aria-busy` | 새 답을 받는 동안 50%로 흐린 글자(약 1.5초) | 가라앉은 뒤 다시 잰다. 그래도 나오면 실제 결함이다 |
| `hover-layout-shift` | 지도에서 초점을 받은 시도의 테두리가 새로 그려지는 것 | 버린다. 같은 규칙이 짚은 건너뛰기 링크(`본문으로 건너뛰기`)는 밀림은 아니지만 실제 결함이다 — 초점을 받으면 안쪽 여백이 0이 된다 |
| `cramped-padding` | 위아래 여백을 줄 높이로 준 작은 이름표(`새 결과 N건`) | 버린다 |
| `measure align` | 32건 모두 막대 끝의 숫자, 시계의 이름표, 서로 다른 칸의 끝을 견준 것 | 지금 화면에서는 쓰지 않는다. `optical`은 0건이었다 |

- 한국어 글이라서 잘못 잡은 것은 없었다. 대신 소스 검사(`detect <폴더>`)는 정규식으로 읽어서 Tailwind class로 정한 대비·글자 크기를 보지 못한다.
  소스가 0건이어도 화면을 재야 한다.
- 화면 검사 한 번은 평균 11초, 소스 전체는 2.3초였다.

## 명령 24개

모두 부를 수 있다. 원문의 `craft`는 새 작업을 부르는 옛 이름이다.

| 때 | 명령 | 우리 쪽에서 지킬 것 |
| --- | --- | --- |
| 살피기 | `critique`, `audit` | 저장소를 고치지 않는다. 판정 1·4·13·14 |
| 다듬기 | `polish`, `layout`, `typeset`, `distill`, `quieter`, `adapt` | 확정 디자인 안에서만. 값은 토큰에서 고른다(판정 2·5) |
| 튼튼히 | `harden`, `optimize`, `onboard`, `clarify` | 판정 12·15·16. 느린 까닭은 먼저 잰다 |
| 움직임 | `animate`, `delight` | 판정 1·6·16 |
| 부탁받을 때만 | `bolder`, `colorize`, `overdrive`, `shape`, `craft`, `live`, `generate` | 판정 3. `live`는 아래 |
| 기준 문서 | `init`, `document`, `extract` | 판정 2. 토큰은 `eatbid.css`, 공용 부품은 `eatbid-component-design`이 먼저다 |

`detect --changed`는 바꾼 파일만 본다. `motion-capture`는 창을 1000×760으로 고정해 그 안에 보이는 것만 누를 수 있고, 10초 넘는 애니메이션이 있는
화면(홈·결과)은 거절한다. 펼침판이 커지는 움직임(Motion 라이브러리)은 찍지 못하고 순간이동처럼 나온다. 그 움직임은 Playwright로 재야 한다.

### `live` — 화면에서 골라 시안 셋을 견주기

Next 16.4.6에서 붙는다(들인 날 확인). 요소를 고르고, 시안 셋을 화면에서 넘겨 보고, 하나를 받아 소스에 넣는 데까지 됐다. 쓸 때 지킬 것은 다음과 같다.

1. 로컬 fixture 서버로 띄운 화면에만 쓴다. 처음에는 `apps/web/.impeccable/live/config.json`에
   `{"files":["src/app/layout.tsx"],"insertBefore":"</body>","commentSyntax":"jsx","cspChecked":true}`를 써야 뜬다.
2. 소스 자리는 늘 `--file`로 준다. 자동 찾기는 큰따옴표 `className="…"`만 찾아서, 작은따옴표를 쓰는 우리 코드에서는 50초 뒤 엉뚱한 파일을 짚었다.
3. 접힌 칸은 단추 하나가 덮고 있어 무엇을 눌러도 그 단추만 골라진다. 칸을 펼친 뒤 고르거나 말로 자리를 준다.
4. 켜면 `apps/web/src/app/layout.tsx`와 `apps/web/.gitignore`를 고친다. 끝나면 `live-server stop`을 부르고 `git diff`로 두 파일이 원래대로인지 본다.
   `.gitignore`는 도구가 되돌리지 않는다. 받은 시안에는 `impeccable-carbonize` 표시가 남으므로 정리한 뒤 커밋한다.
5. 화면 글 고치기는 저장까지만 확인했다. `Apply edit`을 누른 뒤의 적용은 40초 안에 오지 않았고 까닭은 모른다.

## 서브에이전트 5개

`.claude/agents/`에 복사하지 않는다. 그 폴더에 두면 모든 세션의 에이전트 목록에 늘 실린다. 필요할 때 일반 서브에이전트에게 원문 파일을 읽혀 쓴다.

```text
.claude/skills/ext-impeccable/upstream/agents/<이름>.md를 읽고 그 지침대로 해라. 머리의 tools·disallowedTools·maxTurns도 지켜라.
ext-impeccable/SKILL.md의 판정 표가 원문보다 먼저다.
```

| 이름 | 쓰는 명령 | 들인 날 |
| --- | --- | --- |
| `impeccable-documenter` | `document` | 돌려 봄 |
| `impeccable-motion-reviewer` | `animate` | 돌려 봄 — 증거가 모자라 `recapture`를 냈다. 위 `motion-capture` 한계 때문이고 지침대로다 |
| `impeccable-finish-reviewer` | `new-work` | 돌리지 않음 — 방향 계약과 승인된 시안으로 새로 지은 화면이 있어야 한다 |
| `impeccable-manual-edit-applier` | `live` | 못 돌림 — `live`에서 적용 사건이 오지 않았다 |
| `impeccable-asset-producer` | `new-work-comp` | 못 돌림 — 이미지 도구나 API key가 필요하다(판정 18) |

## 훅 — 켜지 않는다

원문 훅은 세 자리(`SessionStart`, `PostToolUse`의 `Edit|Write`, `Stop`)에서 검사기를 돌려 새 지적을 알려 준다. 막지는 않는다. 사본 폴더에서 켜 보고 정했다.

| 잰 것(2026-12-30, 다른 세션이 함께 도는 PC) | 값 |
| --- | --- |
| 파일 하나 고칠 때 | 중앙값 0.29초(최대 1.7초). 넷이 겹치면 중앙값 2.3초 |
| 세션 시작 / 답을 끝낼 때 | 0.17~0.27초 / 0.85~0.99초 |
| 우리 파일 64개를 고쳤을 때 알린 것 | 0건 |
| 일부러 넣은 나쁜 예 | 그라데이션 글자와 깨진 그림을 알렸다 |

- 지금 켜면 얻는 것이 없다. 우리 코드에는 훅이 보는 소스 규칙에 걸릴 것이 없고, 실제 결함은 띄운 화면(`detect <주소>`)에서만 나왔다. 여러 세션이
  함께 도는 PC에서 수정마다 0.3초 넘게 더하고, 모든 세션에서 샌드박스 밖 실행 파일을 돌리게 된다.
- 판정 2가 풀려 지금 디자인의 `DESIGN.md`가 생기면 토큰 밖 값을 새 줄에서 짚을 수 있다. 그때 다시 잰다. 초안으로 시험했을 때는 `detector.advisoryRules`를
  `include`로 두어야 나왔고, 고치지 않은 옛 줄까지 함께 나와 시끄러웠다.
- 켤 때는 `upstream/settings.json`의 세 항목을 `.claude/settings.json`에 경로만 바꿔 더하고 `.impeccable/config.json`의 `hook.enabled`를 `true`로 바꾼다.
  `hooks on`은 개인 설정에 쓰므로 쓰지 않는다. 기존 훅(`format-on-edit`, `korean-reply`)은 그대로 두고, lint·typecheck·test 판정을 대신하지 않는다(AGENTS 22).

## 다시 받기

1. 새 `skill-v*` 태그 하나를 고르고 커밋 sha를 적는다. 가지를 따라가지 않는다.
2. 그 커밋의 tarball을 빈 임시 폴더에 풀고 `.claude/` 전부와 `LICENSE`·`NOTICE.md`를 `upstream/`에 통째로 바꿔 넣는다.
   `scripts/impeccable`, `scripts/impeccable.cmd`, `scripts/engine-checksums.txt`, `settings.json`의 diff는 본문까지 읽는다. 새 네트워크 주소나 새 쓰기 자리가 있으면 위 표를 고친다.
3. 파일마다 `git hash-object`가 원문 트리의 blob sha와 같은지 본다
   (`gh api "repos/pbakaus/impeccable/git/trees/<sha>?recursive=1"`). 그 뒤 `upstream.sha256`을 다시 만든다. 한 줄이
   `<sha256>  ./<upstream/ 기준 경로>`이고 경로 순이다.
4. `--version`, `detect --list-rules`, `context --target apps/web`이 도는지 보고, 규칙 수·명령 수가 이 머리와 다르면 고친다.
5. `pnpm agent:skills:write`로 투영을 다시 만들고 [외부 스킬 판정표](../../../docs/governance/external-skills.md)에 한 줄을 남긴다.

> 외부 스킬은 참고 자료다. 루트 AGENTS.md·Accepted ADR·검사기 > REVIEW.md·apps/web/AGENTS.md·우리 스킬 > 외부 스킬 차례로 따른다.
> 외부 쪽이 나아 보이면 근거와 함께 사용자에게 올리고, 외부 규칙만을 근거로 우리 규칙이나 화면을 조용히 바꾸지 않는다.
