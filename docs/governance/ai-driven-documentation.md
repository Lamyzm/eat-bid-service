---
id: DOC-GOVERNANCE
status: active
canonical_for: cross-agent-knowledge-and-delivery-workflow
last_reviewed: 2026-12-23
review_trigger: workflow-tool-or-document-authority-change
---

# Codex·Claude Code 기반 AI-driven 운영체계

## 1. 결론

eatbid는 특정 AI 도구의 대화나 task list가 아니라 **공유 작업 계약과 검증 가능한 저장소
상태**를 중심으로 운영한다.

```text
제품 outcome
  → GitHub issue
  → 필요할 때만 OpenSpec delta / ADR
  → 한 writing agent의 격리 구현
  → 다른 agent의 독립 review
  → PR + CI + 사람이 확인한 evidence
```

문서 수나 AI가 생성한 코드량은 진척도가 아니다. 사용자가 승인한 범위, 실제 diff, 재현 가능한
검증 evidence가 일치할 때만 완료다.

## 2. 진실 원천

| 질문 | 권위 | 권위가 아닌 것 |
|---|---|---|
| 현재 제품 경계와 비목표는 무엇인가? | `docs/architecture/product-and-quality.md` + Accepted ADR | roadmap 확장 가설, agent 대화 |
| 어떤 capability 가설과 outcome 순서로 성장하는가? | `docs/product/roadmap.md` | Project의 임시 메모 |
| work item의 문제·scope·acceptance는 무엇인가? | GitHub issue | agent 대화, Markdown roadmap 상태, Linear(읽기 전용 기록) |
| 여러 work item의 우선순위·담당·진행 상태는 무엇인가? | GitHub issue의 열림·닫힘·assignee·label | 별도 Markdown task board |
| 기능 행동이 이번 변경에서 어떻게 달라지는가? | GitHub issue acceptance, 필요 시 OpenSpec delta | 구현자가 대화에서 만든 암묵적 가정 |
| 시스템 경계를 왜 선택했는가? | Accepted ADR | plan, PR 코멘트만으로 남긴 결정 |
| 제품 판단(무엇을 왜 하지 않기로 했는가)은 무엇인가? | `docs/product/decisions/`(PDR) | agent 대화, PLANNING-LOG 서술 |
| 목표 데이터·런타임 구조는 무엇인가? | `docs/architecture/` | 현재 코드에서 우연히 추론한 구조 |
| 실제 구현은 무엇인가? | 병합된 code·schema·migration | spec 또는 plan의 예상 파일 목록 |
| 완료됐는가? | PR diff + CI + acceptance evidence | agent의 “완료했습니다” 선언 |
| 운영자는 어떻게 실행·복구하는가? | `docs/operations/` runbook | 개인 shell history |
| 반복 절차를 agent가 어떻게 수행하는가? | 공용 Agent Skill + 저장소 script | 매번 복사하는 장문 prompt |

같은 상태를 두 진실 원천에서 관리하지 않는다. 링크는 허용하지만 상태·acceptance·결정을 복사하지
않는다.

## 3. 공통 계층과 도구별 adapter

### 3.1 공통 계층

- `AGENTS.md`: 모든 사람·Codex·Claude가 지키는 불변식과 필수 읽기 지도
- `ARCHITECTURE.md`, architecture docs, ADR: 목표 구조와 결정
- GitHub issue: 작업 문제, scope, acceptance, owner, 우선순위·상태, 결정과 handoff(ADR 0073)
- OpenSpec change: 중대형 행동 변경의 delta 계약
- repository script와 CI: deterministic verification
- PR: 구현 diff, review, 실행 evidence

### 3.2 Claude Code adapter

- 루트 `CLAUDE.md`는 `@AGENTS.md`를 import하고 Claude 전용 최소 지침만 둔다.
- 하위 `CLAUDE.md`도 같은 위치의 `AGENTS.md`를 import하는 adapter로만 사용한다.
- 과거 `.claude/rules/`의 사고 기록은 `docs/evidence/claude-incident-lessons/`에 보존하며 현재
  Claude 지침으로 자동 로드하지 않는다.
- Claude auto memory와 session task는 개인 실행 보조물이다. 다른 machine·agent와 공유되는 결정
  기록으로 인용하지 않는다.
- Claude session hook은 세션 시작 현황을 보여 주고, 끝난 세션이 남긴 것을 치우고, 닫힌 일의 보드 카드를 `끝`으로 옮긴다(ADR 0132). 세션 잠금이나 claim은
  두지 않는다(ADR 0073). hook은 공용 script를 부르기만 하고, hook 자체에 유일한 품질 규칙을 구현하지 않는다.
- `.claude/skills`는 `.agents/skills`의 생성 projection이다. `pnpm agent:skills:write`로만 갱신하고
  `pnpm architecture:check`가 drift를 실패시킨다.
- Claude 세션은 issue 가지에서 스스로 커밋하고 `pnpm workflow:pr`로 PR을 연다. claim이나 세션 잠금은 없다.

### 3.3 Codex adapter

- Codex는 `AGENTS.md`와 현재 저장소의 skill 지시를 따른다.
- Codex task/thread의 plan과 goal은 실행 보조 상태다. GitHub issue나 PR의 공유 상태를 대신하지 않는다.
- 장기 자동화는 준비된 GitHub issue, 격리 workspace, CI 판정이 갖춰진 뒤에만 도입한다.
- 공용 advisory 리뷰는 도구별 prompt가 아니라 `pnpm review:ai -- --provider auto`를 사용한다. Codex와 Claude Code는
  같은 계약을 실행하는 교체 가능한 provider이며 실제 실행·격리·폴백·실패 정책은
  [`ai-code-review.md`](../operations/ai-code-review.md)와 ADR 0026이 소유한다.

### 3.4 GitHub issue와 git hook

- Codex와 Claude Code는 같은 `gh` 로그인으로 issue를 읽고 쓴다. 별도 MCP 연결이나 API key는 없다.
- 가지는 `<type>/<N>-<slug>`이고 `pnpm workflow:pr`이 본문에 `Closes #N`을 넣어 병합 때 issue를 닫는다. 같은 명령이
  issue를 보드에 올리고 `리뷰`로 옮긴다(ADR 0132).
- git hook은 `.githooks/pre-commit`(변경 범위 architecture 검사)과 `pre-push`(main 직접 push 거절, 선택적
  AI advisory)뿐이다. 한 worktree를 한 세션이 쓰는 규칙은 잠금이 아니라 세션을 나누는 사람이 지킨다.
- 인계 절차는 [`agent-resume.md`](../operations/agent-resume.md)를 따른다. 결정 근거는 ADR 0073이다.

## 4. 작업 계약

모든 delivery work는 대화 기록 없이도 다음 질문에 답해야 한다.

1. 어떤 사용자의 어떤 문제인가?
2. 성공하면 관측 가능한 결과가 무엇인가?
3. 이번 변경 범위와 비목표는 무엇인가?
4. 어떤 evidence가 이 주장을 뒷받침하는가?
5. 어떤 acceptance로 완료를 판정하는가?
6. 데이터 권위, 제품 경계, 운영 경계를 바꾸는가?
7. 무엇을 실행해 검증하고 무엇을 검증하지 못했는가?

이 질문의 기본 소유자는 GitHub issue다. 자세한 명세가 필요해도 issue에는 목적·scope·acceptance와
OpenSpec/ADR/PR 링크가 남는다.

도구 사이의 필드 소유권은 다음처럼 나눈다.

| 필드 | 유일한 owner |
|---|---|
| problem, outcome, scope, non-goals, high-level acceptance, risk, work type | GitHub issue |
| writing owner | GitHub issue assignee와 가지·worktree |
| priority, status, blocker | GitHub issue(열림·닫힘, label, 댓글) |
| 상세 `ADDED | MODIFIED | REMOVED` behavior | 선택된 OpenSpec change |
| 아키텍처 결정과 supersession | ADR |
| acceptance별 실행 evidence와 확인하지 못한 범위 | PR |

OpenSpec이 존재해도 GitHub issue의 승인 scope와 outcome을 넓힐 수 없다. 충돌하면
`Accepted ADR·AGENTS > 승인된 GitHub issue scope > OpenSpec 상세 behavior > 구현 plan` 순서로 멈춰
사람이 계약을 갱신한다. 상위 문장을 하위 문서에 복사해 해결하지 않는다.

## 5. 변경 규모별 workflow

| 규모 | 기준 | 공유 계약 | 실행 |
|---|---|---|---|
| S | 행동 의미나 경계를 바꾸지 않는 작은 수정 | 간단 Issue + 짧은 acceptance | 한 agent 구현 → 필요한 검증 → 위험에 따라 review |
| M | 기존 화면 행동, API contract, 분석 presentation 변경 | Issue + 명시적 acceptance, 필요할 때만 OpenSpec delta | human scope gate → 한 agent 구현 → 다른 agent review |
| L | 새 제품 흐름, 데이터 소유권, DDL, 런타임·시스템 경계 변경 | Issue + delta spec + 필요한 ADR | discovery/human gate → 격리 구현 → 독립 review와 전체 evidence |

복잡하다는 이유만으로 문서를 늘리지 않는다. 사람 또는 다음 agent가 구현 전에 합의해야 하는
행동 차이가 있을 때만 OpenSpec을 사용한다.

## 6. OpenSpec 도입 원칙

OpenSpec은 전면 설치 대상이 아니라 **brownfield delta-spec 파일럿 후보**다.

- 기존 시스템 전체를 역문서화하지 않는다.
- 현재 바꾸는 작은 capability만 `ADDED | MODIFIED | REMOVED`로 기록한다.
- 첫 파일럿은 아키텍처 전환 전체가 아니라 경계가 분명한 실제 변경 하나로 한다.
- change가 끝나면 살아 있는 spec에 합치고 change artifact를 archive한다.
- issue 상태, 담당자, 일정, PR evidence를 OpenSpec에 복사하지 않는다.
- 한 파일럿을 끝낸 뒤 이해 시간, 중복, 누락, archive 동작을 검토하고 표준화 여부를 결정한다.

첫 후보는 `오늘의 투찰함에서 변경·재입찰 상태를 구분해 보여주는 한 흐름`처럼 UI·API·데이터
acceptance가 작고 분명한 변경이 적합하다. `F-001` 전체를 한 번에 파일럿으로 삼지 않는다.

## 7. Codex와 Claude의 협업 규칙

### 운영 역할과 작업량

Codex는 범위·선행조건·결정 원문을 확인하고, Claude Code는 정해진 범위의 주 구현자가 된다.
Codex가 제출 diff와 증거를 검토하고 하나의 dev에 통합한다. 같은 변경을 두 AI가 다시 구현하지
않는다. 기본 동시 writer는 한 명이며, 경로와 계약 의존성이 분리된 인프라·프론트 작업에만
별도 issue/worktree로 두 명까지 허용한다. subagent는 독립 조사·명세 검토처럼 작게 분리된 일에 쓴다.

실행 단위는 **사용자가 확인할 수 있는 작은 결과 하나**다. Kanban의 작업량 제한과 짧은 명세,
필요한 데이터→API→화면 연결을 함께 적용한다. ‘프론트 완료’처럼 범위가 열린 일을 통째로 넘기지
않는다. 반복 실행은 [공통 delivery Skill](../../.agents/skills/eatbid-supervised-delivery/SKILL.md)을 쓴다.

### 7.1 한 work item, 한 writing agent

- 파일을 쓰기 전에 GitHub issue를 만들거나 고르고, `가지/worktree | owned paths`를 issue 댓글에 남긴다.
- 이미 다른 writing owner가 있거나 그 세션이 살아 있는지 확인할 수 없으면 파일을 쓰지 않고 read-only
  조사·review만 한다.
- 한 issue는 가지·worktree 하나에서만 쓰고, 한 worktree는 세션 하나만 파일을 쓴다. 이를 막는 잠금은 없으므로
  세션을 나누는 사람이 지킨다(ADR 0073).
- 다른 agent는 같은 파일을 병렬 수정하지 않고 research, 공격적 review, 검증을 맡는다.
- 병렬 구현이 필요하면 파일 소유권을 분리하고 별도 worktree를 사용한다.
- handoff는 “대화 요약”이 아니라 GitHub issue, OpenSpec/ADR, 실제 diff, 검증 결과로 한다.

### 7.2 독립 review

M/L 변경은 구현하지 않은 다른 agent가 다음 순서로 검토한다. S 변경은 위험과 diff 크기에 따라
독립 review를 생략할 수 있다.

1. **spec review:** 사용자 outcome, 비목표, unknown, 아키텍처 경계가 닫혔는가?
2. **diff review:** 구현이 승인 범위만 바꾸고 데이터 권위를 지켰는가?
3. **evidence review:** acceptance별 evidence가 실제 상태에서 재현되는가?

한 agent가 “계획 → 구현 → 자기확인”을 모두 수행한 결과는 독립 검토를 대체하지 않는다.

### 7.3 agent team 사용 경계

- 여러 가설이 독립적인 조사, 공격자/수비자 토론, 서로 다른 영역의 review에 사용한다.
- 순차 작업, 같은 파일 편집, 강하게 의존하는 작은 작업에는 단일 agent를 사용한다.
- agent team의 공유 task list는 GitHub issue를 대체하지 않는다.

### 7.4 PR evidence와 CI

- PR은 Issue 링크, acceptance별 evidence, 실행한 검증, 실행하지 못한 검증, 잔여 위험을 가진다.
- CI가 `pull_request`에서 실행된 경우에만 `CI 통과`라고 말한다. `.github/workflows/validate.yml`은
  publication 권한 없이 architecture·test·build와 frontend browser evidence를 검증한다.
- image publish·서명·promotion workflow를 PR 검증에 재사용하지 않는다. 자동 agent delivery를
  열더라도 publish 권한이 없는 PR validation workflow만 merge 판정에 사용한다.
- 원격 `main` protection에 required check가 연결되기 전에는 scope에 맞는 local command evidence,
  구현하지 않은 reviewer의 검토, 사람의 명시적 승인이 모두 있을 때만 임시로 merge할 수 있다.
  `required check 미구성`을 그대로 남기며 자동 merge는 금지한다.
- CI가 실패했는데 agent의 자기확인이나 사람의 승인만으로 우회하지 않는다.

### 7.5 작업 묶음과 통합 판정

위임할 때 다음을 고정한다. GitHub issue는 이 묶음의 범위·상태를 소유하고 Git 문서 원문을 복제하지 않는다.

| 항목 | 필요한 내용 |
|---|---|
| 결과 | 사용자 질문, 변경 행동, 비목표, acceptance |
| 기준 | 시작 commit, 명세·PDR/ADR의 경로와 상태·적용 절, 디자인 원본 버전, 소비 계약 commit |
| 소유 | issue, worktree, writer session, 허용 경로, 기존 재사용 대상 |
| 증거 | acceptance별 검사, 고정 fixture·viewport·테마·필터·패널 상태, 실제 API 검증 대상 |
| 인계 | 결과 commit, 실행한 검사와 실패, 잔여 차이, 결정 필요 사항 |

구현자는 처음과 인계 전에 기준 파일을 대조한다. 원문이 없거나 대체·변경되면 해당 결정을 추측하지
않고 총괄에게 알린다. 계약 변경의 영향을 받은 소비자만 기준을 갱신하고 관련 검사를 다시 실행한다.
hash 일치는 이해의 증명이 아니므로 실제 예시 한 개로 값·선택 대상의 의미도 확인한다.

UI 인수는 두 증거로 나눈다. **같은 fixture와 viewport**로 시안 충실도를 비교하고, **실제 API
자료**로 값·선택·빈 상태를 확인한다. 회차 수가 다른 실제 화면 캡처 하나만으로 픽셀 일치를
판정하지 않는다. 시안에 맞추려고 실제 행을 숨기거나 모의 데이터를 서비스에 섞지 않는다.

인프라는 단계별 테스트 외에 재시작 후 부족분 회수, 동일 입력의 멱등성, 불완전 실행의 발행 차단을
확인한다. 재생성 검증은 격리 환경/파생 사본에서 실행한다. 실제 운영 삭제나 호스트 재부팅을 하지
않았다면 수행했다고 쓰지 않는다. 5년 전체 수집의 완료와 작은 내부 화면 검증은 별도 인수 조건이다.

결정적 gate 뒤 `pnpm review:ai`의 읽기 전용 advisory를 사용한다. 총괄은 diff와 제출 증거를 검토하고
실제 통합 commit에서 필요한 smoke를 확인한다. 원인 없이 전체 검사를 계속 반복하지 않는다.
‘구현 검증’, ‘dev 통합’, ‘운영 배포’, ‘사용자 인수’는 각각 확인된 상태만 보고한다.

### 7.6 사용자 판단과 비용

새 제품 의미·비교 분모·자료 노출 범위·과금 경계·기존 결정을 뒤집는 행동은 총괄이 선택지, 영향,
권고를 정리해 사용자에게 묻는다. 승인된 범위의 컴포넌트 재사용·간격·테스트·복구는 계속 진행한다.
질문이 남은 동안 독립 작업은 수행하며, 답을 기다리는 시간으로 승인을 대신하지 않는다.

Claude CLI에는 관련 원문과 작은 작업 묶음만 전달한다. 관련 수정은 같은 세션으로 이어가고 무관한
작업은 새 세션으로 시작한다. 저장소 hooks를 유지하고 별도 과금 key나 권한 우회 옵션을 주입하지
않는다. 첫 세 작업에서 제공되는 사용량·소요 시간·재작업 횟수를 기록하되 구독 사용량과 API 청구액을
혼동하지 않는다. Codex 구현 중복 감소가 목표이며 총 토큰 절감을 미리 보장하지 않는다.

## 8. GitHub issue 운영안

이 저장소의 GitHub issue가 작업 계약과 상태를 소유한다(ADR 0073). 2026-11-17 전의 Linear issue는 읽기
전용 기록이며 옮기지 않는다. 다시 할 일이 생기면 GitHub issue를 새로 만들고 본문에 옛 `EAT-N`을 적는다.

- 상태: 열림은 할 일·진행 중, 닫힘은 병합(`Closes #N`) 또는 취소다. 막힌 일은 본문 첫 줄과 댓글에 막힌
  조건을 적는다.
- 우선순위와 분류는 label로만 표시하고, 실제 약속이 없는 target date와 진척률 숫자는 만들지 않는다.
- Outcome, work type, risk, spec 링크는 issue 본문이, 검증 evidence는 PR이 소유한다.

작업을 다른 session에 넘길 때 issue 댓글에 `현재 상태 | 다음 행동 | blocker | 마지막 evidence`만 남긴다.
과거 대화 전체를 복사하지 않는다.

## 9. 문서 수명과 hygiene

| 종류 | 수명 규칙 |
|---|---|
| product/architecture/ADR | 질문별 권위 문서 하나를 유지한다. |
| active Issue/OpenSpec change | 현재 scope와 acceptance만 담고 완료 후 닫거나 archive한다. |
| implementation plan | 실행 당시 기록이다. 완료 후 현재 상태를 설명하는 문서로 사용하지 않는다. |
| research/audit | 관측 시점의 evidence다. 결정으로 승격되면 권위 문서를 링크한다. |
| generated reference | code/schema에서 재생성하며 수기 편집하지 않는다. |

저장소가 공개이므로 새 문서·issue·PR에 실제 사용자의 업체 이름·사업자번호·가족 관계·업체별 성적을 적지 않는다.
예시의 업체는 `업체 가`·`가나푸드` 같은 지어낸 이름으로, 사람은 `실사용자`·`사용자 A`로 쓰고, 업체 번호가
필요한 도구는 실행할 때 받는다.
새로 넣는 조사 자료와 fixture에도 `900-00-00016`처럼 지어낸 사업자번호를 쓴다.

다음 신호가 반복되면 문장을 더 쓰지 말고 기계적 장치로 승격한다.

- 같은 review 지적 두 번 이상 → lint/test/공용 Skill 후보
- 반복 shell 절차 → repository script 후보
- 누락 시 데이터 손상 가능 → CI 또는 runtime gate
- 제품 판단이 필요한 예외 → 자동화하지 않고 human gate

## 10. 도입 순서

1. `AGENTS.md`와 얇은 Claude adapter를 공통 진입점으로 사용한다.
2. 기존 roadmap은 capability와 outcome gate만 소유하게 한다.
3. 새 delivery work는 GitHub issue의 공통 intake 형식(문제·범위·범위 밖·인수 기준)으로 시작한다.
4. 공통 delivery 절차로 시안 복원 한 묶음을 Claude에 위임하고 dev 인수까지 확인한다.
5. 다음으로 Argo 복구 한 묶음과 작은 실제 데이터 연결을 검증한다. OpenSpec 설치는 이 파일럿의 선행조건이 아니다.
6. Issue 품질, worktree 격리, CI 판정이 안정된 뒤에만 장기 agent orchestration을 검토한다.

## 11. 참고한 공식 자료

- [The Kanban Guide — 흐름과 진행 중 작업량](https://kanbanguides.org/the-kanban-guide/)
- [Claude Code — 프로그램에서 실행](https://code.claude.com/docs/en/headless)
- [Claude Code — 비용과 context 관리](https://code.claude.com/docs/en/costs)
- [OpenAI — Harness engineering](https://openai.com/index/harness-engineering/)
- [Claude Code — project memory와 AGENTS.md import](https://code.claude.com/docs/en/memory)
- [Claude Code — Agent Skills](https://code.claude.com/docs/en/slash-commands)
- [Claude Code — parallel agents와 worktrees](https://code.claude.com/docs/en/agents)
- [Claude Code — hooks](https://code.claude.com/docs/en/hooks-guide)
- [GitHub — 키워드로 issue 연결](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)
- [OpenSpec](https://github.com/Fission-AI/OpenSpec)
- [OpenSpec — existing projects](https://github.com/Fission-AI/OpenSpec/blob/main/docs/existing-projects.md)
- [GitHub Spec Kit](https://github.github.com/spec-kit/)
- [Thoughtworks Technology Radar Vol. 34](https://www.thoughtworks.com/content/dam/thoughtworks/documents/radar/2026/04/tr_technology_radar_vol_34_en.pdf)
