# 네 층의 원본과 우리 규칙에 맞춘 판정 (#870)

원본은 뭇별(onnuri-attendance) 저장소다. 다른 저장소라 읽기만 했고, 2026-12-12에 아래 세 곳을 대조했다.

- `.agents/skills/onnuri-component-design`과 그 본문 `docs/architecture/component-design.md`: 증상 → 확인할 사실 → 선택지 표
- `docs/architecture/changes/2026-09-29-month-editor-restructure.md` §9: 네 층 표, god hook 실패 조건, 조합 먼저, 증거 없이 하지 않을 것, 패턴 표
- `.agents/skills/refactor-loop`와 `scripts/report-complexity.mjs`: 복잡도 표로 대상 고르기, 구현자·리뷰어 분리, 전/후 기록

## 그대로 옮긴 것

| 뭇별 | 우리 자리 |
| --- | --- |
| 네 층(순수 도메인·정책 / 좁은 훅 / 도메인 UI / 조립) | SKILL.md 3절 표 |
| 실패 조건: 조립 300→60줄, `use<화면>Model` 240줄 | 3절 "god hook 금지" |
| 조립은 중재자(Mediator). 조정은 남기고 결정만 뺀다 | 3절 "조립은 중재자다" |
| 조합 먼저: 중계 props는 slot으로, context는 깊고 정말 공유될 때만 | 3절, 4절, 7절 냄새 표 |
| 증거 없이 하지 않을 것: 길이만 보고 나누기, 6줄 DOM 도우미, 이름만 바꾸는 훅, utils 통, 구현 하나인 interface | 3절 "나눌 이유가 없으면" |
| 복잡도 표는 대상을 고르는 단서이고 gate 밖 | 8절, `tools/quality/report-web-complexity.mjs` |
| 리팩터링에 동작 변경을 섞지 않고, 성격 시험을 먼저 돌린다 | 8절 |

## 우리 규칙과 부딪혀 고친 것

| 뭇별 | 우리 규칙 | 판정 |
| --- | --- | --- |
| 폴더 `_features/<기능>/{ui,model,lib}`, 조립은 `_widgets` | ADR 0075: 일 폴더 `_<일>/{components,hooks,remotes,utils}`, 조립은 화면의 `_components` | **우리 꼴.** 층을 종류 폴더에 대응시켰다: ①=`utils`, ②=`hooks`·`remotes`, ③=`components`, ④=화면 `_components`나 일의 뿌리 컴포넌트. 새 폴더 이름을 만들지 않는다 |
| 순수 계산은 기능의 `lib` | AGENTS 15: 사정률·금액·시간 같은 업무 계산은 `packages/domain` | **우리 규칙.** web의 ①은 표시 판정(union·규칙표·전이)까지다. 업무 계산은 domain으로 간다 |
| "역할 세 종류 중 둘이면 무조건 분리"는 자동 적용하지 않을 것 | 우리 옛 스킬: 셋 중 둘 이상이면 나눈다 | **합쳤다.** 둘 이상이면 나눌 후보이고, 잣대는 "바뀌는 까닭의 수"다. 같은 상호작용의 가까운 코드(단추와 그 열림 상태)는 ③에 함께 둔다. 사장님 지시(god 컴포넌트를 무조건 없앤다)는 판정·조회·조립이 한 파일에 있는 경우에 적용한다 |
| 폼은 TanStack Form `appForm`, 예외 둘 | #868: web 모든 폼을 TanStack Form과 shadcn Field로, 손 폼은 gate로 막음 | **#868이 소유.** 스킬은 층만 정한다: 폼 정의는 ②, Field로 감싼 칸은 ③. 세부 꼴은 #868이 정한다 |
| 조립은 client 훅이 전제 | ADR 0028: 기본은 server component, 읽기는 로더 `load-*.ts`가 `{ kind }` union | **우리 규칙.** server 조립에는 ②가 없다. 읽기는 로더, ②는 client 잎 안에만 |
| 화면 공용 primitive를 따로 말하지 않음 | `shared/ui`의 shadcn·Base UI primitive(#866) | **층 밖 재료.** primitive는 도메인을 모르고 ③이 조합한다 |
| 겹친 삼항은 검사기(`nested-ternary`)가 막음 | 우리 스킬: 삼항 하나까지, 두 단이면 union. 검사기는 없음 | **보고만.** 복잡도 표의 삼항 깊이 2가 신호다. 검사기는 이번에 들이지 않는다. 옛 자리가 많아 기준 목록부터 필요하고, 그 판정은 화면 리팩터링 issue에서 한다 |
| boolean props 단서 3 | 우리 스킬: 셋을 넘으면 합성 검토 | **우리 값.** 표의 단서는 4다 |
| 파일 크기 300줄, 검사기는 바꾼 파일 경고 | AGENTS 18과 `lint:web-boundaries` `source-file-size`: 300줄 넘으면 실패, waiver는 owner·reason·splitTrigger | **우리 규칙.** 표는 같은 줄 셈(`physicalLineCount`)과 waiver 표지를 읽고, 300줄 칸에 넘음/waiver를 보인다. 신호에는 실패를 걸지 않는다 |
| refactor-loop: 묶음 브리프 틀, 변경 기록 `docs/architecture/changes`, master 직접 push | ADR 0073: GitHub issue 하나·가지 하나, `pnpm workflow:pr`, 위임은 `eatbid-supervised-delivery` | **우리 절차.** 변경 기록 문서를 따로 만들지 않고 issue와 PR 본문에 전/후 표와 판정을 남긴다. 구현자와 리뷰어 분리는 `REVIEW.md`와 delivery 스킬을 따른다 |
| 패턴 표(Strategy는 자료로, union+reducer, 규칙표, Adapter 등) | 우리 스킬 2절(union+switch), 6절(`as const` 표) | **필요한 것만.** union·`satisfies Record` 표·규칙표는 이미 2·6절과 맞는다. 클래스 계층·render props·HOC·Container/Presentational은 쓰지 않는다(네 층이 대신한다) |
