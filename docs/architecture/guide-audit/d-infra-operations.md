---
id: GUIDE-AUDIT-D
status: active
canonical_for: guide-audit-infra-operations-release-ai-setup
last_reviewed: 2026-12-10
review_trigger: guide-infra-or-release-or-agent-setup-rule-change
---

# 가이드 대조 D — 인프라·운영·출시·AI 작업 세팅

> issue #573. 조사일 2026-12-10, 기준 `origin/main` `f1ce5c90`(#552·#555 병합 뒤).
> 가이드 원문: `C:/Users/kano/research_notes/새 프로젝트 구조 회고/`(저장소 밖, 사장님 개인 조사 노트)의 `guide/` 아래
> 출시-체크리스트-한국·런북-첫-사고·AI-작업-세팅·AGENTS-뼈대·첫날-입구·구축기-eat-bid·시범-기록과 상위 폴더의
> day1-infra·backup-security·cost-model·test-dev-release·claude-harness.
> 이 장부는 가이드의 권위를 빌리지 않는다. 우리 규칙은 `AGENTS.md`와 Accepted ADR이 소유한다. 이 장부는 "가이드의 이 규칙이
> 지금 우리 저장소에 있나"를 grep 증거로 적은 조사 기록이다. 사장님 지시는 "들일 수 있는 것은 최대한 들인다"이다. 그래서
> "의도적으로 다름"은 가이드의 목적을 다른 방법으로 이미 이루거나, 전제(AWS·새 저장소)가 우리와 다를 때만 쓴다.
> 운영 안정성 설계(백업 복구 리허설 자동화, 오프사이트 사본, 장애 시나리오, 비용)는 #566이 설계한다. 이 장부는 그쪽으로 넘길
> 줄을 "→ #566"으로 적고 설계를 겹쳐 쓰지 않는다.

## 0. 읽는 법

- **상태**: `적용`(규칙대로이고 시험·검사기가 지킨다) · `부분`(일부만, 또는 사람 손으로만 지킨다) · `미적용` · `의도적으로 다름` ·
  `해당 없음`(그 규칙의 전제가 우리에게 없다: AWS, 이메일 발송, 광고 등).
- **증거**: `경로:줄` 또는 `grep 패턴 → 건수`. 운영 공개 주소(`https://eatbid.net`)를 읽은 것은 "공개 주소 읽기"로 적는다.
  운영 클러스터·DB에는 쓰지 않았다.
- **할 일**: 아래 PR 표의 번호, 다른 issue(→ #N), 또는 사장님·총괄 결정(§10).

| PR | 가지 | 무엇 |
|---|---|---|
| ① | `docs/573-guide-ledger` | 이 장부 + 사고 런북 보강(복원 전 현재 상태 덤프, 세션 무효화, 복원 뒤 비밀 회전, 미리 채워 둘 표) |
| ② | `chore/573-agents-size-check` | AGENTS.md 사슬 크기 검사기(28KiB, merge-base 대비) + `tools/agent-config` 시험을 게이트에 + 변경 범위 기준이 낡은 로컬 main으로 넘어가던 결함 |
| ③ | `ci/573-browser-evidence-on-cancel` | 브라우저 검증 증거를 시간 초과 취소에서도 올림 + `LANG=C.UTF-8` |
| ④ | `feat/573-post-deploy-host-check` | 배포 후 확인이 사이트맵·robots·정본·og 주소의 호스트를 단언 |

## 1. 출시-체크리스트-한국

### 1.1 먼저 알아 둘 것

| # | 가이드 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| 1.0-1 | 회원가입·분석으로 개인정보를 다루면 처리방침은 출시 전 필수 | 적용 | `apps/web/src/app/(public)/privacy/_site/components/site-policy.tsx`, 공개 주소 읽기 `/privacy` 200 | — |
| 1.0-2 | 결제는 사업자 필요, 테스트 키로 개발만 | 해당 없음(지금) | 결제 코드 없음(grep `toss|portone` in `apps/` → 0) | 요금 기획 #559 |
| 1.0-3 | 광고 수익만으로는 통신판매 아님, 국취제 신고 | 해당 없음 | 광고 없음. 사장님 개인 사정 | — |
| 1.0-4 | 식별 안 하는 행태정보는 동의 없이 처리, EU식 쿠키 배너 의무 아님 | 적용 | 분석 도구 없음(grep `posthog|umami|gtag` → 0), 쿠키는 로그인 세션뿐 | — |

### 1.2 A. 출시 전

| # | 가이드 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| A-1 | 처리방침: 처리위탁·국외이전 표, 쿠키 거부, CPO 이메일 | 적용 | 공개 주소 읽기 `/privacy`: "위탁" 10회·"국외" 10회·"보호책임자" 8회·Cloudflare·Google 명시 | 백업 위치(R2) 국외이전 기재는 §6 B-10 |
| A-2 | 최소 수집, 만 14세 확인, 탈퇴 시 파기 | 부분 | Google 로그인 이메일·이름만(`incident-runbook.md` §6), 사업자 대상이라 14세 확인 해당 없음. 탈퇴 경로는 확인 못 함 | 탈퇴·파기 절차 확인 → #567(법무 기획) |
| A-3 | 이용약관: 데이터 정확성 면책, 원문 출처, 삭제 요청 창구 | 적용 | `apps/web/src/app/(public)/terms`, `docs/operations/eat-source-terms.md` | — |
| A-4 | 푸터에 저작권·게시중단 수령인 이메일(저작권법 제103조 ④) | 미적용 | grep `게시중단|저작권|takedown` in `apps/web/src` → 0 | 바닥글은 #569(A1 셸) 경로. 수령 주소는 사장님 결정(§10-3) |
| A-5 | 위치 기능은 좌표를 서버에 안 보내거나 신고 | 해당 없음 | 사업장 위치는 주소 문자열을 사람이 등록, 단말 좌표 수집 없음(grep `geolocation` in `apps/web/src` → 0) | — |
| A-6 | 메일: SPF·DKIM·DMARC, 트랜잭션 메일만 | 해당 없음 | 메일 발송 코드 없음(grep `nodemailer|resend|smtp` in `apps/` → 0) | 메일을 보내기 시작하면 다시 본다 |
| A-7 | GSC·네이버 서치어드바이저 등록, 사이트맵, robots에서 Yeti·Googlebot 허용, SSR | 부분 | `apps/web/src/app/sitemap.ts`·`robots.ts`. 공개 주소 읽기: robots는 `/privacy`·`/terms`만 허용하고 나머지 `Disallow: /`(작업 화면은 로그인 뒤라 의도). 네이버 등록 흔적 없음 | 등록은 계정 일이라 사장님(§10-4) |
| A-8 | 소유확인은 `metadata.verification` | 미적용 | grep `verification:|naver-site-verification` in `apps/web` → 0 | GSC가 DNS 확인이면 불필요. 메타데이터 중앙화는 #569 ③ |
| A-9 | Daum 봇(`Daumoa`)을 `htmlLimitedBots`에 | 부분 | grep `htmlLimitedBots` → 0. 공개 주소 읽기: Daum·Yeti·카카오 UA로 `/privacy` 200, `og:image` 1개씩 나옴 | 지금은 응답에 메타가 다 실려 있어 급하지 않다. 스트리밍 메타데이터를 쓰게 되면 #569 |
| A-10 | Event JSON-LD | 해당 없음 | 공개 행사·공고 화면이 없다(공고는 로그인 뒤) | — |
| A-11 | OG는 https 절대 주소, 카카오 디버거 확인 | 적용 | 공개 주소 읽기 `/login`: `og:image`=`https://eatbid.net/opengraph-image?…` | — |
| A-12 | OG 이미지 URL에 판 표식(`?v=`) | 적용 | Next가 `opengraph-image?<hash>`를 붙인다(공개 주소 읽기) | — |
| A-13 | 카카오 스크랩 UA로 curl → 200 + og | 적용 | 공개 주소 읽기: `facebookexternalhit/1.1; kakaotalk-scrap/1.0` UA로 `/privacy` 200, og 있음 | — |
| A-14 | 배포 뒤 smoke가 canonical·og:url·og:image·sitemap `<loc>`의 **호스트**를 단언 | 미적용 → ④ | `tools/agent-workflow/post-deploy-check.mjs`는 응답 코드·시간·`x-eatbid-build`만 봤다 | **④에서 들임**: 사이트맵 loc·robots Sitemap(필수)과 `/login`의 canonical·og·twitter 절대 주소(있으면)의 호스트·프로토콜 단언. 지금 `/login`에는 canonical이 없어 og·twitter 이미지만 본다. 운영 본문으로 실패 0 확인 |
| A-15 | 실기기 3종(iOS Safari·삼성 인터넷·카카오톡 인앱) | 해당 없음(지금) | PC가 메인(사장님 결정), 투찰은 PC의 eaT에서 | 휴대폰 화면을 열 때 #569 |
| A-16 | 넓은 화면 2560·3440·3840 제목 자리 | — | 화면 뼈대 | #569 ④ |
| A-17 | 분석은 Umami·PostHog(식별 안 함)로 시작, 이벤트 사전 | 미적용 | grep `posthog|umami|plausible|gtag` → 0 | 제품 결정(§10-5). 도입하면 처리방침 위탁·국외이전 갱신을 같은 PR에 |
| A-18 | 비용 알림(AWS Budgets) | 해당 없음 | AWS를 쓰지 않는다(집 PC Hyper-V VM의 k3s, `docs/operations/k3s-hyperv-vm.md`) | 비용 모델은 → #566 |
| A-19 | 업타임 모니터 | 부분 | 감시 회차 심장박동(`infra/base/workflows/expectation-check.yaml:92`, `EATBID_HEARTBEAT_URL`)은 있다. 그러나 이 핑은 클러스터 **안** 감시가 끝났다는 신호라, 터널이 끊겨 바깥에서 사이트가 안 열려도 울리지 않는다. 바깥에서 `https://eatbid.net`을 두드리는 HTTP 점검은 저장소에서 못 찾음 | Better Stack에 HTTP 점검 하나 추가(계정 일, §10-6). → #566 장애 시나리오에 "터널 끊김" 줄 |
| A-20 | 크롤러 dead-man switch | 적용 | 위 심장박동 + `apps/dataplane/src/eatbid/monitoring/heartbeat.py` | — |
| A-21 | 도메인 자동 갱신 | 부분 | `docs/operations/accounts-and-secrets.md:23` "만료일 확인 필요(자동 갱신 여부 포함)" | 사장님 확인(§10-7) |
| A-22 | (확장) 단일 목적·최소 권한·권한별 사유·처리방침 URL·2단계 인증 | 적용 | `apps/extension/STORE.md`(개인정보 보호 관행, 처리방침 URL `https://eatbid.net/privacy`), 게시 완료(ADR 0079) | — |

### 1.3 B. 수익화 전 · C. 사람이 붙기 전

| # | 가이드 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B-1~B-7 | 국취제·업종코드·광고 기재·결제 심사·MoR·유료 약관·광고 수신동의 | 해당 없음(지금) | 광고·결제 없음 | 결제는 #559, 법무는 #567이 본다 |
| C-1 | 문의 채널·응답 SLA·공개 상태 페이지 | 미적용 | 상태 페이지 없음. 고객은 전화로 연락 | 고객이 셋을 넘으면(§10-8). 사고 때 "한 줄 공지"는 ①에서 런북에 넣음 |
| C-2 | 대량 발송 요건 | 해당 없음 | 메일 없음 | — |
| C-3 | B2B 위탁계약·안전성 확보조치 문서 | 미적용 | 문서 없음 | #567(법무) |
| C-4 | 팀원 생기면 처리방침 취급자 갱신·관리자 2단계 인증·권한 분리 | 부분 | 운영자는 Google 로그인이라 2단계 인증은 Google 계정 설정에 달렸다. 운영자 권한은 `OperatorGuard`로 분리 | 팀원이 생길 때 |
| C-5 | 크롤링 대상과의 관계: robots·약관 준수, 차단 대응 절차 | 적용 | `docs/operations/eat-source-terms.md`, `collection-runbook.md` §4.6 `source-hold` | — |
| C-6 | 분석에서 사용자 식별 전에 처리방침 갱신 | 해당 없음 | 분석 없음 | A-17과 함께 |

## 2. 런북-첫-사고

권위 문서는 `docs/operations/incident-runbook.md`(#488, PR #504)다. 가이드의 꼴과 대조했다.

| # | 가이드 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| R-0 | 알게 된 시각(T0)을 KST로 적고 72시간 시계 시작 | 적용 | `incident-runbook.md` §1-2, §6.1-1 | — |
| R-1 | 분류: 가용성·데이터·보안·비용 + 개인정보 관련 여부 | 적용(비용 제외) | §1-1 "넷 중 하나". 비용 폭주는 종량제 클라우드가 없어 해당 없음 | — |
| R-2a | 지혈(가용성): 점검 페이지, 최근 배포 롤백 | 부분 | §2 단계 5 → `main-authority-cutover.md` §7. 점검 페이지는 없다 | 점검 페이지는 만들지 않는다(고객 소수, 전화가 빠름). 롤백 명령은 ① 표 |
| R-2b | 지혈(보안): 자격 회전, **세션 전체 무효화**, R2 토큰 폐기, 노드 격리 | 부분 → ① | 회전은 `accounts-and-secrets.md` §3. 세션 무효화 절차는 없었다 | **①**: `app.auth_session` 삭제를 사람이 하는 절차로 적음 |
| R-2c | 지혈(데이터): 쓰기 중지, **복원보다 먼저 현재 상태 덤프** | 부분 → ① | 수집 멈춤은 `collection-runbook.md` §4.3.3. 복원 전 덤프 지시는 없었다 | **①**: §4에 넣음 |
| R-3 | 증거 보존(파드가 사라지기 전에 로그 export) | 적용 | §6.1-3, `backup-and-restore.md` §4.9(실행 로그는 R2 `workflow-logs/`) | — |
| R-4 | 일회용 DB에서 먼저 복원하고 행 수 대조 → 전환, **전환 뒤 복원된 DB 안 비밀 회전** | 부분 → ① | §4-3이 리허설 먼저를 말한다. 비밀 회전은 없었다 | **①**: 복원된 `app`에 있던 세션은 무효화한다고 적음 |
| R-5 | 법 트랙 72시간·신고 요건 셋·접속기록으로 범위 산정 | 적용 | §6.2·§6.3(법 조문 근거와 확인일) | 접속기록(누가 무엇을 조회) 표는 없다 → §6 B-14 |
| R-6 | 소통: 상태 페이지·공지 한 줄 먼저 | 미적용 → ① | 없었다 | **①**: "고객에게 한 줄 먼저(전화·문자)" |
| R-7 | 사후 7일: 타임라인·원인·**왜 감시가 못 잡았나**·고친 것·리허설 항목 | 부분 → ① | §7에 시간선·원인·재발 방지. "감시가 왜 못 잡았나"는 없었다 | **①**: 넣음 |
| R-8 | 크롤러 품질 사건(0건·채움률) 증상→원인 | — | 수집 관측 | #572(C 크롤러) |
| R-9 | 미리 채워 둘 표(공지 경로·롤백·세션 무효화·크롤러 멈춤·키 목록·신고처) | 미적용 → ① | 흩어져 있었다 | **①**: §8 표 |
| R-10 | 출시 전에 한 번 소리 내어 따라 해 본다 | 미적용 | 리허설 기록 없음 | → #566(복구 리허설 설계)에 사고 런북 낭독 1회를 넣어 달라고 요청 |

## 3. AI-작업-세팅 · AGENTS-뼈대 · claude-harness

| # | 가이드 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| AI-1 | `AGENTS.md`(뿌리+앱별): 저장소만 봐선 모르는 결정만, 본보기 파일 표 | 부분 | 뿌리 `AGENTS.md` 14,861B, `apps/web/AGENTS.md` 25,596B. 본보기 표("따라 할 파일/피할 꼴")는 없다 | 본보기 표는 #569·#570이 화면·배선 본보기를 정한 뒤 `apps/web/AGENTS.md`에. 뿌리는 이 issue 밖(총괄) |
| AI-2 | `CLAUDE.md`: 첫 줄 `@AGENTS.md` + 몇 줄, 200줄 미만 | 적용 | `CLAUDE.md` 24줄, 첫 줄 `@AGENTS.md` | — |
| AI-3 | **크기 상한 검사**: 뿌리→폴더 AGENTS 합 28KiB 넘으면 CI 실패 | 미적용 → ② | 검사기 없었다. `apps/web` 사슬 40,457B(39.5KiB) — Codex 기본 32KiB를 넘어 뒤쪽이 Codex 세션에 닿지 않는다 | **②**: `tools/agent-config/check-instruction-size.mjs`를 architecture gate에. 원장 없이 merge-base 대비로 판정(넘친 사슬은 늘면 실패). `apps/web` 줄이기는 #569·#570에 요청(§10-1) |
| AI-4 | `REVIEW.md`: 경로별로 걸 스킬·체크리스트 | 적용 | `REVIEW.md` 8,290B | — |
| AI-5 | `docs/decisions/` MADR, 기각한 대안 필수 | 적용(이름만 다름) | `docs/adr/`(main에 0092까지, 0093~ 번호는 열린 PR들이 선점), `docs/adr/README.md` | — |
| AI-6 | `DEFERRED.md`: 미룬 것 + 도입 조건 + 검토일 | 부분 | 뿌리 파일은 없다. 미룬 것은 각 ADR의 "켜는 조건" 표에 흩어져 있다(예: `docs/adr/0046-*.md` 결정 8 표). 이 장부 §10에 인프라 쪽 미룬 것을 조건과 함께 모았다 | 뿌리 `DEFERRED.md`를 만들지는 총괄 결정(§10-2) |
| AI-7 | `docs/operations/agent-resume.md` | 적용 | 있음 | — |
| AI-8 | 스킬 정본 `.agents/skills`, `.claude/skills`는 생성 사본, CI 동일성 검사 | 적용 | `tools/agent-config/sync-skills.mjs` + architecture gate `agent-skills` | ②: 그 시험 파일이 어떤 게이트에도 없던 것을 `test:quality`에 넣고, 드러난 `__pycache__` 오판을 고침 |
| AI-9 | 스킬은 REVIEW.md 경로표에 이름을 박은 것만 | 부분 | 판단 규율 스킬 23개(`adversarial-review`…`widen-the-solution-space`)가 `.agents/skills`에 있다. claude-harness 조사에서 21개가 REVIEW·AGENTS 어디에도 안 걸림 | 지우거나 REVIEW 표에 거는 일은 총괄 결정(§10-2). 세션 brief에서 실제로 부르는 것(`fresh-context-review` 등)은 남길 근거가 있다 |
| AI-10 | 전역 `~/.claude/skills`에 프로젝트 스킬 복사 금지 | 저장소 밖 | 전역에 `eatbid-*` 셋이 남아 있다(claude-harness §3) | 사장님 PC 정리(§10-2) |
| AI-11 | 훅: 운영 push 차단·운영 DB/클러스터 확인·편집 뒤 포맷·cd 복합 차단·한국어 답 | 적용 | `.claude/settings.json` matcher `Bash|PowerShell`·`Edit|Write|MultiEdit`, `tools/agent-hooks/{production-push,ops-command,format-target,cd-compound,korean-reply}.mjs` + `agent-hooks.test.mjs` | 손대지 않음(issue 범위 밖, 약하게 만들지 않음) |
| AI-12 | 넓은 훅(`matcher: "*"`)·lease/claim 금지 | 적용 | `.claude/settings.json`에 `*` matcher 없음, ADR 0073 | — |
| AI-13 | 추적 안 되는 개인 훅 설정 금지(`.codex/hooks.json`이 지워진 스크립트를 가리킴) | 저장소 밖 | `git ls-files .codex` → 0. 로컬 `.codex/hooks.json` 잔재는 각 PC 문제 | 사장님 PC 정리(§10-2) |
| AI-14 | 서브에이전트 scout·implementer·verifier, verifier는 읽기 전용 도구 | 부분 | `.claude/agents/` 없음. 대신 세션 brief가 "손대지 않은 리뷰어 둘(반증·실사용)"을 매번 띄운다(메모리 규칙) | 정의 파일을 두면 읽기 전용을 도구 목록으로 강제할 수 있다. 쓰이는 길(REVIEW.md에서 이름으로 부르기)과 함께 들일지 총괄 결정(§10-2) |
| AI-15 | 리뷰 최대 3회, 결과를 `리뷰 루프:` 한 줄로 남기고 검사 | 부분 | 화면 PR은 `## 디자인 리뷰` 절이 CI 검사(`tools/agent-workflow/design-review.mjs`, #435). 회차 상한·`리뷰 루프:` 줄 검사는 없다 | 총괄 결정(§10-2) |
| AI-16 | 구조 변경 커밋과 동작 변경 커밋을 나눈다 | 부분 | AGENTS.md "테스트 이름만 바꿀 때 assertion을 함께 고치지 마라"가 비슷한 뜻. 일반 규칙·검사 없음 | 리뷰 관점으로 충분(검사기 없음) |
| AI-17 | 린트 오류 문구에 고치는 법 | 적용 | 예: `tools/agent-config/check-instruction-size.mjs` 실패 문구, `run-checks.mjs` 각 검사기 | ②도 따름 |
| AI-18 | 할 일 원천은 GitHub issue + 보드 하나 | 적용 | ADR 0073, `pnpm workflow:pr` | — |
| AI-19 | 무거운 작업 잠금 | 부분 | 잠금은 저장소 밖 `F:/eatbid-local/heavy-lock`(사람·세션 규칙). 저장소 스크립트 없음(grep `heavy-lock` → 0) | PC 한 대 규칙이라 저장소에 넣지 않는다(의도적으로 다름) |
| AI-20 | worktree 자동 정리 | 부분 | 저장소 스크립트 없음. 데스크톱 앱의 worktree 정리 기능을 쓴다 | — |
| AI-21 | CI required check가 유일한 판정자 | 적용 | ADR 0050, `validate.yml` 집계 job | — |
| AI-22 | `review:ai`·`agent:eval`은 나중에(잠들었다) | 부분 | `package.json`에 `review:ai`·`agent:eval`이 남아 있다. `agent-eval.test.mjs`는 ②에서 처음으로 게이트에 들어가 통과를 확인 | 지울지는 총괄 결정(§10-2) |
| AI-23 | AGENTS-뼈대: 오류·시간 예산 DB 8s<API 10s<브라우저 12s | — | 배선 | #570·#571(#571 PR의 ADR 0109 초안, 아직 main에 없음) |
| AI-24 | AGENTS-뼈대 "하지 말 것" 금지 패턴 | — | 화면·배선 | #569·#570 |

## 4. 첫날-입구 (D 경로 칸)

| # | 가이드 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| E-0 | 계정·대장 `docs/ops/vendors.md`, 비밀값은 Infisical에만 | 적용(이름 다름) | `docs/operations/accounts-and-secrets.md`(외부 계정 표·클러스터 비밀 표), ADR 0022 | "확인 필요" 칸이 남았다(§10-7) |
| E-1 | 금지 import를 일부러 넣으면 실제로 막힌다 | 적용 | `tools/architecture/check-*-boundaries.mjs`와 그 시험 | — |
| E-1b | lefthook·oxlint·knip·dependency-cruiser | 의도적으로 다름 | git hook은 `.githooks` + `tools/git/configure-hooks.mjs`, 경계는 자체 검사기 | 같은 목적을 다른 도구로 |
| E-5a | infra: health 배포(walking skeleton) + 바깥 심박 | 부분 | 배포는 Argo CD, 심박은 A-19와 같다(클러스터 안 감시 신호) | A-19 |
| E-5b | 배포 smoke가 200이 아니라 canonical·og:url·sitemap 호스트를 읽는다 | 미적용 → ④ | A-14 | ④ |
| E-5c | 백업·복원 리허설 1회 | 적용 | `docs/operations/backup-and-restore.md` §4.3(2026-09-16 리허설, 핵심 표 행 수 일치) | 자동화는 §6 B-4 |
| E-5d | 공개 전 A단계 | 부분 | §1.2 | §10 |

## 5. day1-infra (인프라 쪽 줄)

서버 코드 안의 줄(outbox·감사 로그·`can()`·tenant_id·큐 래퍼·캐시·검색)은 #571(B 백엔드)이 대조한다. 여기서는 인프라·관측·배포만 본다.

| # | 가이드 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| I-1 | 구조화 로그 필수 필드(ts·level·service·env·trace_id·request_id…) | 부분 | ADR 0012·0046 결정 3이 `trace_id`·`build_sha`를 정했다. 실제 필드 적용은 server·dataplane 코드 | #571·#572 |
| I-2 | **OTel SDK를 Day 1에** | 미적용 | ADR 0046 결정 1(Accepted)이 "web·server·dataplane은 OTel SDK로 계측"이라 정했지만 SDK가 없다: `@opentelemetry/sdk*` grep → 0(`THIRD_PARTY.md`의 `@opentelemetry/api`는 Sentry가 끌고 온 것) | ADR과 코드가 어긋난 것이라 가이드와의 충돌은 아니다. 후속 issue 후보(§10-9) |
| I-3 | trace context를 큐 payload에 전파 | — | ADR 0046 결정 3 | I-2와 함께 |
| I-4 | Sentry Day 1 | 부분 | web에 배선은 있다(`apps/web/src/instrumentation-client.ts:8` `dsn: process.env.NEXT_PUBLIC_SENTRY_DSN`, `next.config.ts`). DSN은 빌드 인자 `vars.NEXT_PUBLIC_SENTRY_DSN`(`.github/workflows/build.yml:340`)인데 저장소 변수가 0개라(`gh variable list` → 빈 목록) 운영 빌드에서 꺼져 있는 것으로 보인다. ADR 0046 결정 8의 켜는 조건 "운영자 아닌 사용자가 생길 때"는 고객 업체가 생겨 이미 찼다 | 켜려면 Sentry 계정·DSN과 유입 제어(같은 결정 8)가 필요하다 — 계정 만들기는 사장님(§10-9) |
| I-5 | 제품 분석 이벤트 이름 규약 | 미적용 | A-17 | §10-5 |
| I-6 | Cloudflare DNS Day 1, 파일은 R2, Docker 이미지 배포 | 적용 | `infra/base/tunnel.yaml`(클러스터 안 터널), R2 `eatbid-lake`, `Dockerfile.*` | — |
| I-7 | 환경 셋 이름 고정 local·staging·prod, zod env | 적용(이름 다름) | `infra/envs/{dev,prod}`, ADR 0051 | — |
| I-8 | drizzle generate + 파일 커밋 + 배포 단계 migrate, push 로컬 전용 | 적용 | AGENTS.md 10항, `infra/base/migration.yaml`(Sync hook wave 1) | — |
| I-9 | 크롤러 실행: DBOS·Hatchet, **Argo 재도입 금지(K8s 전제)** | 의도적으로 다름 | AGENTS.md 9항, ADR 0007. 우리는 K8s를 이미 운영하므로 가이드의 전제("K8s를 운영하지 않을 거면")가 아니다 | — |
| I-10 | Kafka·Redis·검색 엔진은 나중 | 적용 | AGENTS.md 11항 | — |

### 5.1 가이드가 묻지 않은 단일 호스트 위험

가이드는 클라우드 전제라 아래를 묻지 않는다. 우리가 실제로 겪었거나 겪을 수 있는 것이라 같은 꼴로 적는다.

| # | 위험 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| H-1 | 호스트 Windows Update 자동 재시작 | 부분 | 2026-11-10·12-04·12-09 세 번, 매번 약 6분 끊김과 백업 한 회차 빠짐(`incident-runbook.md` §2.1). 무인 복구는 되지만 재시작 시각 정책이 없다 | 재시작 시각(밤 예약 사이 빈틈) 결정은 사장님(§10-0) |
| H-2 | 정전·인터넷 회선·UPS | 미적용 | UPS·회선 이중화 기록 없음. 끊기면 사이트·수집·백업이 함께 멈추고, 안에서 보내는 심장박동도 끊겨 Better Stack이 울린다 | → #566 장애 시나리오 |
| H-3 | VM 디스크 소진 | 부분 | 2026-10-01~07 퇴거로 Postgres 교체 30회 이상(`backup-and-restore.md` §2). 덤프는 파이프로 바꿨고 디스크 경보는 감시 원장에 있는지 확인 못 함 | → #566 |
| H-4 | 수동 Secret 여섯이 VM 안에만 있음 | 부분 | `accounts-and-secrets.md` §2, 바꾼 뒤 사람이 `Export-EatbidManualSecrets.ps1`을 돌려 Infisical에 복구 사본을 맞춘다(같은 문서 37줄). 그 손을 빠뜨린 채 VM을 잃으면 옛 값으로 복구된다 | → #566(복구 리허설에 사본 확인 포함) |

## 6. backup-security — Day-1 체크리스트

| # | 가이드 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| B-1 | 매시 `pg_dump -Fc`를 FIFO로 R2에 스트림, incoming→확정 이동 | 적용 | `infra/base/workflows/db-backup.yaml:80`(`--no-sync`, 파이프), `backup-and-restore.md` §2 | CNPG 전환은 ADR 0085(Proposed) |
| B-2 | **오프사이트 사본**: 다른 회사·다른 자격의 버킷에 주 1회 이상 | 미적용 | 백업과 raw가 같은 R2 버킷 `eatbid-lake`(`backup-and-restore.md:14`). `docs/ARCH-DELIVERY.md:707` "오프사이트가 없다… 아직 안 했다". ADR 0012 "raw와 DB backup을 독립 위치에"(`docs/adr/0012-*.md:16`)와도 어긋난다 | → #566(복구 설계). 운영 쓰기라 이 issue에서 하지 않는다 |
| B-3 | 백업 신선도 감시: 객체의 나이와 크기로 | 적용 | `apps/dataplane/src/eatbid/monitoring/backup.py:76`(RPO 1h, 최소 1MiB) | — |
| B-4 | 월간 자동 복원 리허설(일회용 DB + 행 수 대조 + 결과 기록) | 부분 | 손 리허설 `tools/ops/restore-drill.sh`(2026-09-16 1회). 자동 없음 | → #566 |
| B-5 | raw R2: 덮어쓰지 않는 키 + **raw prefix bucket lock** + 크롤러 토큰 범위 축소 + lifecycle | 부분 | 키는 content-addressed(`docs/architecture/stack/data-platform.md:30`). bucket lock 없음(grep `bucket lock|object lock` → 문서 한 줄 "검토 조건"뿐). 토큰 `eatbid-r2` 하나가 수집·백업 둘 다 읽기·쓰기(`accounts-and-secrets.md:46`) | → #566. 토큰 분리(수집용·백업용)와 bucket lock은 Cloudflare 콘솔 일이라 사장님 계정(§10-6) |
| B-6 | 키 목록 한 장(암호화 키·패스프레이즈·DB 마스터 비밀번호의 보관 위치) | 적용 | `accounts-and-secrets.md` §1·§2(위치만, 값 없음) | ①에서 런북 §8 표가 이 장부를 가리킴 |
| B-7 | OpenTofu state encryption | 해당 없음 | OpenTofu를 쓰지 않는다(grep `tofu|terraform` in `infra/` → 0) | — |
| B-8 | RPO/RTO 숫자, 재 보지 않은 값은 "모름" | 적용 | `backup-and-restore.md:98-101`(RPO 최악 약 70분, 데이터 RTO 약 16분, "전체 RTO는 모른다") | — |
| B-9 | 백업은 전용 역할로(소유자 자격 아님) | 미적용 | `db-backup.yaml:61` "database 소유자 자격을 쓴다" | → #566(CNPG 전환 때 함께) |
| B-10 | 처리방침에 백업 위치(국외 이전) | 확인 필요 | 처리방침에 Cloudflare 이름은 있다. R2 백업 기재 여부는 문장 단위로 확인 못 함 | #567(법무) |
| B-11 | CSP + 기본 보안 헤더 | 부분 | `apps/web/config/security-headers.test.ts`(`frame-ancestors 'none'`, `X-Frame-Options`), 서버 `nosniff`(`apps/server/src/testing/operational-http.e2e.test.ts:185`). nonce `script-src` CSP는 없다 | 화면 경로 #569·#570 |
| B-12 | better-auth CSRF 켬, `trustedOrigins` 정확히 | 적용 | `apps/server/src/bootstrap/create-app.ts:149` `trustedOrigins: webOrigins(environment.corsOrigins)` | rate limit customRules는 #571 |
| B-13 | Cloudflare: Managed Ruleset, 로그인 rate limit, 관리자는 Access, **오리진은 CF만** | 부분 | 오리진은 클러스터 안 터널이라 바깥 포트가 없다(`infra/base/tunnel.yaml`) → CF만 들어온다. 나머지는 Cloudflare 콘솔 설정이라 저장소에서 확인 불가 | 사장님 확인(§10-6) |
| B-14 | 관리자가 회원 정보를 조회하면 `access_log`(넣기 전용, 1–2년) | 미적용 | grep `access_log|접속기록` → 0. 운영자 화면이 고객 계정을 조회한다(ADR 0089) | #567(법무)에서 의무 여부 판단 → 서버 #571 |
| B-15 | pnpm `minimumReleaseAge` | 의도적으로 다름(값) | `pnpm-workspace.yaml` 4,320분(3일). 가이드 권장은 10,080분(7일) | #487이 Dependabot cooldown과 맞춰 3일로 정했다(파일 머리 주석). 악성 배포는 대개 하루 안에 내려간다는 근거가 같다 |
| B-16 | `--frozen-lockfile`, 빌드 스크립트 허용 목록 최소화 | 부분 | CI는 frozen(`validate.yml:50`, `build.yml:147`). `onlyBuiltDependencies` grep → 0(pnpm 10 기본 차단에 맡김) | 다음 공급망 손질 때 |
| B-17 | `legacy-peer-deps`·`shamefully-hoist` 금지 | 적용 | `apps/web/.npmrc`·`apps/server/.npmrc` 삭제(#495) | — |
| B-18 | Actions SHA 고정 | 적용 | `infra/tests/test_actions_pinning.py`(모든 `uses`를 40자 SHA + 판 주석으로 강제) | — |
| B-19 | gitleaks 이력 1회 + PR, push protection | 적용 | `validate.yml:382` `gitleaks git . --redact`, `.gitleaksignore`(이유와 함께) | — |
| B-20 | `pnpm audit`·osv-scanner를 CI에 | 미적용 | grep `pnpm audit|osv-scanner|pip-audit` → 0. Trivy 이미지 스캔(`build.yml`, 경로 조건 PR)과 Dependabot 보안 알림(B-21)이 대신한다. 알림은 PR을 막지 않는다 | Trivy는 이미지 안의 의존성까지 본다. 따로 들일지는 다음 공급망 손질(§10-9) |
| B-21 | Renovate·Dependabot 보안 PR | 부분 | 보안 알림은 켜져 있고(2026-12-25부터) 보안 수정 PR을 저절로 여는 기능은 꺼 둔다. `.github/dependabot.yml`은 버전 업데이트 PR만 연다(주 1회, cooldown 3일, 열린 PR 상한) | 알림은 사람이 읽고 올릴 것을 정한다(#1432) |
| B-22 | AWS 계정 기준선 | 해당 없음 | AWS 없음 | — |
| B-23 | SSRF 가드(사용자 URL 기능 전에) | 해당 없음 | 사용자가 URL을 넣는 기능 없음 | 생기면 그때 |
| B-24 | 로그·Sentry PII redact + 시험 1개 | 부분 | gitleaks는 `--redact`. 서버 로그 redact 규칙·시험은 서버 경로 | #571 |
| B-25 | 수집 항목 최소화(주민번호 없음), 계좌·카드 저장 안 함 | 적용 | `incident-runbook.md` §6 "우리가 가진 개인정보" 목록 | — |

## 7. cost-model

| # | 가이드 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| C-1~C-4 | AWS 서울 단가·규모별 표·NAT·IPv4·Fargate 함정 | 해당 없음 | 집 PC Hyper-V VM 단일 노드 k3s(32GB 호스트로 이전 2026-10-10) | — |
| C-5 | 월 비용을 숫자로 적어 둔다(SaaS 무료 한도·전기요금) | 미적용 | 저장소에 비용 문서 없음 | → #566(비용) |
| C-6 | 프록시 비용이 서버비를 넘는 유일한 변수 | 해당 없음 | 수집은 eaT 공개 API를 직접 부른다 | — |
| C-7 | GitHub Actions 분·캐시 한도가 게이트를 무너뜨린다 | 부분 | 저장소가 공개라 Actions 분 제한이 없다(ADR 0050). 캐시는 `setup-uv enable-cache`만 | — |

## 8. test-dev-release

| # | 가이드 규칙 | 상태 | 증거 | 할 일 |
|---|---|---|---|---|
| T-1 | 모든 시험이 required check 안에 | 부분 → ② | 집계 job이 required 이름 하나를 지킨다(`validate.yml`의 `repository` job, `if: always()`). 그러나 `tools/agent-config/*.test.mjs`(skill 사본 검사·agent-eval 시험)는 어느 스크립트에도 없어 한 번도 CI에서 돌지 않았다 | **②**: `test:quality`에 넣음 |
| T-2 | 릴리스 전용 검사를 PR에서 먼저, 두 workflow 일치를 시험으로 | 적용 | `infra/tests/test_build_contract.py`, ADR 0086 | ③·④는 로컬에서 `infra/tests` 292개를 돌림 |
| T-3 | main 실패 시 issue 자동 | 적용 | `validate.yml` `notify-main-failure` | — |
| T-4 | 집계 job 하나로 required 이름 고정 | 적용 | `validate.yml`의 `repository` job | — |
| T-5 | e2e: `LANG=C.UTF-8`, TZ는 운영과 같게 | 부분 → ③ | `LANG` 지정 없음(러너 기본값 의존). TZ는 러너·운영 파드 모두 UTC(인프라 grep `TZ` → 백업 스크립트의 일시 계산 하나뿐) | **③**: 브라우저 두 job에 `LANG` 박음. TZ는 같아서 두지 않음 |
| T-6 | trace는 `failure() || cancelled()`일 때 올린다 | 미적용 → ③ | `validate.yml:482`·`538` `if: failure()` — `timeout-minutes`에 걸리면 취소라 증거가 안 올라간다 | **③** |
| T-7 | 캐시는 `next build && next start`에서만 시험 | 적용 | `test:e2e:cache`(ADR 0036) | — |
| T-8 | real 레인(진짜 API·PG) e2e | 적용 | `test:e2e:auth`(일회용 PG 컨테이너) | — |
| T-9 | testcontainers 1대 + 템플릿 DB 복제 | 의도적으로 다름 | server는 `apps/server/fixtures/disposable-database.fixture.ts`(docker run), dataplane은 testcontainers | 같은 목적(진짜 PG) |
| T-10 | dev DB `up|reset|down|status`만, 고치는 명령 없음, 시드 시각 `now()` | 적용 | `docs/operations/local-dev-environments.md`, `docker-compose.dev.yml` healthcheck | — |
| T-11 | 첫 실행 10분 이하 주 1회 smoke | 미적용 | 없음 | 저우선. 새 PC 체크리스트가 대신(사람) |
| T-12 | forward-only expand–contract, 롤아웃 전 Job | 적용 | `infra/base/migration.yaml`, ADR 0091 | — |
| T-13 | `drizzle-kit check` + generate diff를 CI에 | 부분 | `pnpm db:check`가 `build.yml:234`(릴리스)에. PR 쪽은 `db-erd`·계약 drift가 본다 | B 경로 #571과 맞출 것 |
| T-14 | squawk | 의도적으로 다름 | ADR 0091 기각 대안: 2.75.0을 지난 마이그레이션에 돌려 자동으로 나가야 할 것까지 막는 오탐 확인. 대신 잠금 재시도·`lock_timeout` | — |
| T-15 | `lock_timeout` 2s + 재시도 | 적용 | ADR 0091 | — |
| T-16 | 마이그레이션 PR은 동시에 하나 | 부분 | 사람 규칙(메모리 "새 마이그레이션 체크리스트"). 검사 없음 | — |
| T-17 | 병합 = 배포(마이그레이션이면 보류) | 적용 | ADR 0081·0091 | — |
| T-18 | 배포 후 빌드 헤더 폴링 + smoke 3회 중 1회 | 적용 | `post-deploy-check.mjs`, ADR 0086 | ④가 호스트 단언을 더함 |
| T-19 | 롤백은 revert PR, 자동 롤백 없음 | 적용 | ADR 0086 | — |
| T-20 | 확장: 경로 바뀐 릴리스만 제출, 서버 kill switch, 옛 버전 호환 | 적용 | ADR 0079, `incident-runbook.md` §5.1(`EXTENSION_MINIMUM_VERSION`) | — |
| T-21 | feature flag(OpenFeature + DB 표) | 미적용 | 없음 | ADR 0081이 보류. 필요해질 때 |
| T-22 | preview 환경은 라벨 PR만 | 의도적으로 다름 | 공유 `dev` overlay 하나(ADR 0051) | — |
| T-23 | Stryker incremental(domain·parser) | 미적용 | 없음 | 저우선(§10-9) |
| T-24 | 시각 회귀 `toHaveScreenshot` | 부분 | 폭별 밀림 e2e(`test:e2e:today`), 디자인 리뷰 스크린샷 절 | 화면 경로 |
| T-25 | 자체 러너 대안 문서화(메모리·로케일) | 해당 없음 | 공개 저장소라 Actions 분 걱정이 없다 | — |

## 9. Accepted ADR과의 충돌 판정

정면으로 부딪히는 규칙은 없다고 판단했다. 그래서 예약한 ADR 번호 0111은 쓰지 않는다. 판단 근거는 다음과 같다.

- **squawk(T-14)**: ADR 0091이 실제 마이그레이션에 돌려 본 결과로 기각했다. 가이드는 새 저장소용 기본값이고, 우리 증거가 더 구체적이다.
- **Argo 재도입 금지(I-9)**: 가이드의 전제는 "K8s를 운영하지 않을 거면"이다. 우리는 K8s를 운영하고 AGENTS.md 9항이 Argo를 정했다.
- **릴리스 지연 7일(B-15)**: ADR이 아니라 #487의 운영 값이다. Dependabot cooldown과 짝이라 한쪽만 바꾸면 PR 설치가 깨진다.
- **OTel·Sentry(I-2·I-4)**: 가이드와 ADR 0046이 같은 방향이다. 어긋난 것은 코드가 ADR을 아직 안 따르는 쪽이다.
- **오프사이트 백업(B-2)**: 가이드와 ADR 0012가 같은 방향이다. 역시 운영이 ADR을 아직 안 따르는 쪽이고, 설계는 #566이 맡는다.

## 10. 결정 대기와 후속

| # | 무엇 | 누가 | 추천 |
|---|---|---|---|
| 10-0 | 백업 오프사이트 사본과 R2 토큰 분리(B-2·B-5·B-9). 지금은 클러스터가 뚫리면 `eatbid-r2` 토큰 하나로 raw와 백업이 함께 지워질 수 있다 | 사장님(Cloudflare·다른 저장소 계정) + #566 설계 | 이 표에서 가장 먼저다. 되돌릴 수 없는 손실은 이것뿐이다. 호스트 재시작 시각 정책(H-1)도 같은 결정 자리에서 |
| 10-1 | `apps/web/AGENTS.md`를 28KiB 사슬 안으로 줄이기(지금 40,457B, 약 11.8KiB 초과) | #569·#570(apps/web 경로) | 규칙 중 검사기가 이미 막는 문장과 폴더 지도를 지운다. ②가 들어가면 이 사슬을 늘리는 PR은 막힌다 — `apps/web/AGENTS.md`뿐 아니라 뿌리 `AGENTS.md`를 한 줄 늘리는 PR도 같은 사슬이라 막힌다. 그래서 ②는 이 줄이기보다 먼저 병합하지 않는 편이 낫다(총괄 판단) |
| 10-2 | AI 작업 세팅 정리: 뿌리 `DEFERRED.md`, 판단 규율 스킬 21개, `.claude/agents` verifier, `리뷰 루프:` 줄, `review:ai`·`agent:eval` | 총괄 | 스킬 21개는 REVIEW 표에 걸지 않을 거면 지운다. verifier 정의는 세션 brief의 "손대지 않은 리뷰어"를 도구 목록으로 강제하는 값이 있다 |
| 10-3 | 게시중단(저작권) 수령 이메일 | 사장님 | 처리방침의 보호책임자 연락처와 같은 주소 |
| 10-4 | 네이버 서치어드바이저 등록 | 사장님 | 공개 화면이 약관·처리방침뿐이라 급하지 않다. 랜딩(#478)이 열릴 때 |
| 10-5 | 제품 분석 도구 | 사장님 | 고객이 셋을 넘을 때. 들이면 처리방침 갱신을 같은 PR에 |
| 10-6 | Cloudflare 콘솔: 바깥 HTTP 업타임 점검(Better Stack), R2 토큰 수집·백업 분리, raw·덤프 prefix bucket lock, WAF·rate limit 확인 | 사장님(계정) + #566 | 업타임 점검이 가장 싸고 빈틈이 크다(터널이 끊기면 지금은 아무도 안 울린다) |
| 10-7 | `accounts-and-secrets.md`의 "확인 필요" 칸(도메인 만료·자동 갱신 등) | 사장님 | 도메인 자동 갱신부터 |
| 10-8 | 상태 페이지·문의 채널 | 사장님 | 고객이 늘 때 |
| 10-9 | 후속 issue 후보: OTel SDK 계측(ADR 0046 결정 1), Sentry DSN과 유입 제어(결정 8 조건 충족), `pnpm audit`/osv-scanner, Stryker | 총괄 | 이 줄 안에서는 Sentry가 먼저다. 켜는 조건이 이미 찼고 web 배선이 있어 DSN과 유입 제어만 남았다 |
