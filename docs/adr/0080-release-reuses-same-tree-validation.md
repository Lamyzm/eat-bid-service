# 0080 — 릴리스는 같은 tree를 검증한 회차를 증거로 받는다

- Status: Accepted
- Date: 2026-12-08
- Supersedes: [ADR 0050](0050-verification-authority-and-merge-gate.md)의 결정을 바꾸지 않는다. 결정 3("같은 검사를
  두 고리에서 돌리지 않는다")을 릴리스 고리에 적용한다. `workflow:tag`의 "main 회차가 초록이어야 한다"는
  조건(EAT-242)은 "같은 tree를 초록으로 검증한 회차가 있어야 한다"로 넓힌다.
- 함께 보는 결정: [0112](0112-merge-queue-target-and-automatic-train.md) — merge queue를 켜면 결정 1의 둘째 규칙(PR head)은 쓰이지
  않고, 큐 커밋 자신의 회차가 증거가 된다. 큐를 켜기 전에 증거 판정이 같은 커밋의 초록 회차를 받게 고친다.
- 관련 작업: #341, 2026-12-08 #339·#340 배포 지연

## Context

2026-12-08에 장애 수정 PR 둘을 운영에 올리는 데 50~60분이 걸렸다. 단계별 실측(최근 10회)은 이렇다.

| 단계 | 걸린 시간 | 무엇을 하나 |
|---|---|---|
| PR CI | 7.6~12.3분 | 경로는 `아키텍처·테스트·빌드 검증`, 그중 `pnpm test` 7.5~9분 |
| 병합 뒤 main validate | 7.6~12.1분 | 같은 tree를 다시 검증한다. `workflow:tag`가 이 초록을 기다린다 |
| 태그 빌드 `test` job | 9.7~13분 | 같은 tree를 세 번째로 검증한다. 이미지 빌드는 이 뒤에 시작한다 |
| 태그 빌드 이미지·서명·promote | 4~5분 | server 이미지가 가장 길다 |

같은 내용을 세 번 시험한다. main ruleset이 병합 전 최신화(strict)와 force-push 금지를 강제하므로, 병합 커밋의
tree는 PR head의 tree와 같다. 2026-12-08 기준 최근 병합 12건을 전부 대조했고, 12건 모두 tree가 같고 PR head가
병합 직전 main을 품고 있었다.

표준 해법은 merge queue(`merge_group` 회차 하나가 병합 전 검증과 main 검증을 겸한다)다. 하지만 GitHub는 merge
queue를 조직 소유 공개 저장소와 Enterprise Cloud 조직 저장소에만 준다(github/docs
`data/reusables/gated-features/merge-queue.md`: "Pull request merge queues are available in any public repository
owned by an organization"). 이 저장소는 개인 소유다.

## Decision

1. **검증 증거는 커밋이 아니라 tree에 붙는다.** 릴리스 커밋 S에 대해 다음 중 하나가 있으면 S는 검증됐다.
   - S 자신의 `validate.yml` 최근 회차가 `success`다(main push 회차).
   - S를 만든 병합된 PR의 head H에 대해, H의 최근 `validate.yml` 회차가 `success`이고, H의 tree가 S의 tree와
     같고, H가 S의 첫 부모(병합 직전 main)를 품는다.

   마지막 조건이 필요한 이유가 있다. pull_request 회차는 H가 아니라 그 순간 main과 합친 merge ref를 시험한다.
   main은 앞으로만 움직이므로 회차 당시의 main도 S의 첫 부모의 조상이다. 따라서 H가 그 첫 부모를 품으면 merge
   ref의 tree는 H의 tree와 같다. 판정은 `tools/agent-workflow/validation-evidence.mjs` 하나가 소유한다.
2. **`workflow:tag`는 이 증거를 받는다.** main 회차가 끝나기를 기다리지 않고 병합 직후 태그할 수 있다. 쓰인
   증거(회차 번호, 사건 종류, head)는 annotated tag 메시지에 남는다. `--hotfix`는 그대로다.
3. **태그 빌드의 `test` job은 증거가 있으면 validate와 겹치는 다섯 단계를 건너뛴다.** 건너뛰는 단계는 아키텍처,
   TypeScript 시험, dataplane 시험·lint·타입체크다. 빌드, strict-peer 설치, delivery 계약, Argo 엄격 lint,
   migration 생성·재실행 검사는 validate에 없으므로 항상 돈다. preflight가 같은 판정 모듈로 증거를 다시 찾는다.
   태그 도구를 거치지 않은 태그도 같은 규칙을 받는다. 증거가 없거나(hotfix) 조회가 깨지면 시험 전부를 돈다.
4. **main push 회차는 계속 돈다.** 이 회차는 더 이상 태그를 막지 않는다. 대신 main 실패를 issue로 남기는
   `notify-main-failure`(EAT-158)의 신호원으로 남는다.

5. **PR CI의 무거운 job을 독립 갈래로 나눈다.** `아키텍처·테스트·빌드 검증` job 안 단계별 실측(run 48032288514)은
   설치 0.5분, 아키텍처 0.3분, dataplane lint·타입체크 0.2분, `test:quality` 1.3분, web·extension·db·contracts·
   domain 시험 0.6분, 서버 사전 빌드 0.4분, **서버 시험 6.3분**, dataplane 시험 1.7분, 빌드 1.0분이다. 서버 시험
   124개 파일은 한 프로세스에서 차례로 돈다(파일별 합 377~448초가 단계 시간과 같다). 그래서 다음 셋으로 나눈다.
   - 나머지(`pnpm test:fast`와 빌드)
   - 서버 시험 shard 셋: 파일 이름순으로 차례로 나눠 갖는다. 실측 파일 시간으로 모의하면 가장 큰 shard가 152~191초다.
   - dataplane 시험

   required check 이름은 집계 job이 이어받으므로 ruleset을 바꾸지 않는다. 경로는 각 갈래 4분 안팎이 되고,
   가장 긴 job은 브라우저 검증(4.3~5.9분)이 된다. `pnpm test`는 로컬에서 여전히 전부를 돈다
   (`test:fast` + 서버 시험).

## Consequences

- 병합에서 운영까지 걸리는 시간이 대략 이렇게 바뀐다(Argo 동기화 제외).
  - 지금: PR CI 약 11분, main validate 약 11분, 태그 빌드 약 16분. 사람·에이전트의 대기 틈을 더하면 50~60분이다.
  - 바뀐 뒤: PR CI 약 5~6분(결정 5), 그 직후 태그, 태그 빌드 약 8~9분(release 전용 검사 약 3~4분과 이미지
    약 5분). 합쳐 15분 안팎이다. strict 때문에 PR이 main을 받아 다시 도는 회차도 11분에서 5~6분으로 준다.
  - 태그 빌드가 짧아지므로 "빌드 중 병합 금지" 창도 16분에서 8~9분으로 준다.
- main push 회차가 빨갛게 끝나도 같은 tree의 PR 회차가 초록이면 태그가 나간다. 이런 일은 tree가 같으므로
  흔들리는 시험이나 바깥 의존(레지스트리, 컨테이너 이미지)이 다를 때만 생긴다. 그 실패는 여전히 issue로 열린다.
  결정 1에 "후보마다 최근 회차"를 두어, 같은 커밋을 다시 돌려 실패한 경우는 증거로 받지 않는다.
- pull_request 회차가 쓰는 workflow 파일은 PR의 것이다. PR이 `validate.yml`을 약하게 고쳐 초록을 만들 수 있다.
  하지만 그 PR이 병합되면 main 회차도 같은 파일로 돌므로, 새 구멍은 아니다. 이 구멍은 PR 검토가 막는다.
- 릴리스 고리에서 사라지는 것은 같은 Linux runner에서 같은 tree를 한 번 더 돌린 결과뿐이다. Windows 이식성 검사
  (`contract-portability`)는 validate에 없으므로 그대로 돈다.

## Rejected alternatives

- **merge queue.** 표준이며 strict 재실행도 없애지만, 개인 소유 저장소에서는 켤 수 없다. 조직으로 옮기면
  가능하다. 그러려면 GHCR 경로(`ghcr.io/lamyzm`), cosign 인증서 identity, Argo가 보는 저장소 주소, ruleset을
  함께 옮겨야 한다. 배포 경로 전체를 다시 검증하는 일이라 이 결정의 범위를 넘는다. 옮긴다면 이 ADR을 merge
  queue로 대체한다.
- **태그 빌드에서 이미지 빌드·스캔·서명을 시험과 병렬로 돌리고 promote만 시험 뒤에 둔다.** 결정 3 뒤에는 test
  job이 3~4분이고 Windows 이식성 검사가 3.4분이므로, 줄어드는 몫은 약 3~4분이다. 대가는 두 가지다. release
  전용 검사(delivery 계약, Argo lint, migration)에 실패한 커밋도 서명된 이미지가 GHCR에 남는다. 그리고 "시험을
  통과한 것만 서명한다"는 순서를 `infra/tests/test_build_contract.py` 세 곳이 일부러 고정하고 있다. 이미지 안에서는
  스캔이 빌드된 이미지를 읽으므로 둘을 병렬로 돌릴 수 없다. 첫 실측 뒤 필요하면 따로 다시 판단한다.
- **의존 설치 캐시.** 설치는 job당 15초 안팎이라 줄일 몫이 거의 없다.
- **strict(병합 전 최신화)를 끈다.** PR 둘이 동시에 열렸을 때의 재실행이 사라진다. 하지만 결정 1의 tree 동치가
  깨지고, ADR 0050 결정 1이 막으려던 "서로 초록인 PR 둘이 합쳐져 빨개지는" 경우가 다시 열린다.
