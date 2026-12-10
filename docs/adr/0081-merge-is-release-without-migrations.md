# 0081 — 마이그레이션 없는 병합은 자동으로 릴리스한다

- Status: Accepted
- Date: 2026-12-08
- Supersedes: [ADR 0050](0050-verification-authority-and-merge-gate.md) 결정 6에서 태그를 남기는 이유인 "prod가 매 병합마다
  움직이면 안 된다"를 대체한다. 태그가 prod publication의 유일한 시작점이라는 결론과 [ADR 0024](0024-free-github-tag-gated-publication.md)의
  annotated tag 경계는 유지한다. `workflow:tag`의 "빌드 중 병합·auto-merge PR 거부"(EAT-233)는 근거가 사라져 없앤다.
- 부분 대체: 결정 1의 "직전 릴리스 이후 `packages/db/drizzle/**`가 바뀌었으면 보류한다"는 [ADR 0091](0091-migrations-retry-locks-and-release-automatically.md)이
  대체한다. migration Job이 잠금을 다시 시도하게 되어, 추가만 하는 마이그레이션은 함께 자동 릴리스하고 지우기·다시 쓰기·큰 표 훑기만 보류한다.
- 관련 작업: #343, #341(ADR 0080)

## Context

[ADR 0080](0080-release-reuses-same-tree-validation.md)으로 같은 tree를 한 번만 검증하게 됐다. PR CI도 5.4분으로
줄었다(2026-12-08 실측). 그래도 병합에서 운영 반영 사이에 사람이 끼는 지점이 둘 남는다.

1. **태그를 누가 언제 만드는가.** 병합 뒤 사람이나 에이전트가 `workflow:tag`를 부를 때까지 아무 일도 일어나지
   않는다. 2026-12-08 #339·#340에서는 이 대기와 조율이 시간의 큰 몫이었다.
2. **빌드 중 병합 동결.** promote는 태그 커밋이 그 순간 `origin/main` HEAD와 같아야 승격했다(v0.1.30 사고 뒤의 guard).
   그래서 빌드가 도는 동안 모든 병합이 멈췄다. `workflow:tag`는 auto-merge가 켜진 PR이 하나라도 있으면 태그를
   거부했다. 병합이 잦을수록 태그 기회가 줄었다.

검토한 방안은 다음과 같다. 시간은 ADR 0080 적용 뒤를 기준으로 했다.

| 방안 | 줄어드는 시간 | 바꾸는 비용 | 판정 |
|---|---|---|---|
| 병합 즉시 자동 릴리스 | 사람 대기 전부, 병합 동결 0 | 중 | **채택** |
| build once, promote(PR에서 이미지를 빌드하고 병합 때는 digest만 승격) | 빌드 약 5분 | 상. cosign identity가 릴리스 태그 workflow에 묶여 있고, PR 회차가 GHCR 쓰기 권한을 갖게 된다 | 다음 단계 후보 |
| 증분 CI(Turborepo `--affected`) | PR CI 경로가 이미 브라우저 job이라 거의 0 | 중 | 기각. 병합 전 고리는 전체를 본다(ADR 0050) |
| 원격 캐시·원격 실행 | 시간 대부분이 캐시 안 되는 bun 시험이라 작음 | 중~상 | 기각 |
| merge queue | strict 재실행 제거 | 개인 저장소라 GitHub가 제공하지 않음 | 기각(조직 이전 때 재검토) |
| Argo Rollouts canary, feature flag | 리드 타임은 그대로이고 위험만 줄인다 | 상(지표 판정, Rollout 전환) | 보류 |

## Decision

1. **`main` 병합마다 `release-on-merge.yml`이 판정한다.**
   - 직전 릴리스 태그(semver 최대) 이후 `packages/db/drizzle/**`가 바뀌었으면 **보류**한다.
   - 그 tree의 검증 증거(ADR 0080)가 없어도 **보류**한다.
   - 둘 다 아니면 다음 patch 버전으로 annotated tag를 API로 만들고, `gh workflow run build.yml --ref release/vX.Y.Z`로
     빌드를 부른다.
   - 이미 태그된 커밋은 건너뛴다.

   판정은 `tools/agent-workflow/release-on-merge.mjs` 하나가 소유한다.
2. **보류는 issue 하나에 쌓는다.** 제목은 "자동 릴리스 보류: 사람이 릴리스할 병합이 있다"다. 열린 issue가 있으면 댓글을
   달고, 없으면 새로 연다. 누적 변경을 보므로, 마이그레이션이 든 병합 뒤의 병합들도 사람이 그 릴리스를 낼 때까지 함께
   멈춘다. 마이그레이션을 전제로 짠 코드가 옛 스키마 위에서 돌지 않게 하려는 것이다. 사람은 지금 절차(동기화 빈틈을
   고르고 `workflow:tag`)로 그 릴리스를 낸다. 그다음 병합부터 자동 릴리스가 다시 돈다.
3. **build.yml은 태그 ref 위의 `workflow_dispatch`도 받는다.** `GITHUB_TOKEN`이 만든 tag push는 재귀 방지 때문에 workflow를
   띄우지 않는다. `workflow_dispatch`는 그 예외다. dispatch여도 `github.ref`·`workflow_ref`가 태그를 가리키므로 cosign
   서명 identity는 사람이 태그했을 때와 같다. preflight와 `infra/generate_slsa_provenance.py`는 두 이벤트 모두에서
   ref가 release tag일 것을 요구한다. 그래서 branch에서 부른 dispatch는 거부된다.
4. **promote 조건을 "main HEAD와 같다"에서 "main이 품고, deploy/prod가 가리키는 릴리스보다 옛것이 아니다"로 바꾼다.**
   - digest 커밋은 main HEAD가 아니라 릴리스 커밋 위에 얹는다.
   - 조상 판정은 원격 compare API로 한다.
   - 옛 태그를 다시 부른 실행은 운영을 되감지 못한다. 되감기는 되돌리는 PR로 한다.
   - 같은 커밋 재빌드는 받는다.
5. **build는 저장소 전체에서 한 번에 하나씩 돈다**(`concurrency: build-release`). promote의 "더 새것" 판정과 force-push
   사이에 다른 빌드가 끼지 않게 하려는 것이다. 대기 중인 옛 빌드는 GitHub가 새 빌드로 바꾼다. 새 릴리스가 옛 릴리스를
   품으므로 잃는 변경은 없다. 그 옛 태그는 쓰이지 않은 버전으로 남는다.
6. **끄는 스위치를 둔다.** 저장소 변수 `EATBID_AUTO_RELEASE`가 `off`면 `release-on-merge.yml`이 돌지 않는다. 그때는
   `workflow:tag` 절차로 돌아간다.

## Consequences

- 리드 타임(PR 열기→운영)은 약 16~19분으로 예상한다. 내역은 PR CI 약 6분, 자동 태그 1분 이내, 빌드 약 9분, Argo
  polling 최대 3분이다. 사람 대기와 병합 동결이 없다. 2026-12-08 이전에는 50~60분이었다.
- 운영 버전이 하루에 여러 번 바뀐다. "prod는 이름 붙은 걸음으로 움직인다"([ADR 0051](0051-dev-overlay-and-unsigned-main-image-lane.md)
  결정 5)는 유지된다. 걸음마다 태그가 붙는다.
- 확장은 직전에 GitHub Release가 있는 릴리스 이후 `apps/extension`·`packages/contracts`·`packages/domain`·lockfile이
  바뀐 때만 크롬 웹 스토어에 낸다. 그대로인데 새 버전을 내면 병합마다 심사가 걸리고 사용자 크롬이 업데이트된다. zip은
  릴리스마다 GitHub Release에 붙는다.
- 문서만 바뀐 병합도 릴리스한다. 이미지 digest가 같으면 promote가 deploy/prod를 옮기지 않으므로 운영에는 영향이 없다.
  빌드 시간만 쓴다.
- auto-sync를 끈 동안 생긴 자동 릴리스는 deploy/prod에 쌓이기만 한다. 다시 켜면 그 시점의 최신이 한 번에 반영된다.
  마이그레이션 릴리스 절차(auto-sync를 끄고 수동 동기화한 뒤 같은 턴에 다시 켜기)는 그대로다.
- 이 ADR을 담은 병합 자체가 첫 자동 릴리스를 일으킨다. 그래서 그 병합 시각은 백업·예약 작업을 피해 고른다.
- 되돌리기: `EATBID_AUTO_RELEASE=off`. promote 조건과 dispatch 허용은 수동 태그에도 해가 없으므로 그대로 둔다.

## Rejected alternatives

- **태그 없이 main push에서 바로 빌드한다.** 서명 identity가 `build.yml@refs/heads/main`이 된다. "태그만이
  publication을 시작한다"(ADR 0024·0050)는 경계와 cosign 검증 정규식, SLSA provenance를 모두 다시 짜야 한다. 태그를
  자동으로 찍으면 그 경계를 그대로 쓸 수 있다.
- **개인 access token이나 GitHub App으로 tag push를 해서 build.yml을 띄운다.** 장기 생존 자격 하나가 생긴다(ADR 0050이
  거부한 이유와 같다). `workflow_dispatch`는 추가 자격 없이 같은 결과를 낸다.
- **reusable workflow로 build.yml을 부른다.** `job_workflow_ref`가 호출한 workflow 쪽이 되어 서명 identity가 갈라진다.
- **Argo CD Image Updater가 레지스트리 digest를 따라간다.** Argo가 보는 ref를 기계 두 곳(promote와 Image Updater)이
  나눠 갖게 된다. 서명 검증과 "deploy/prod보다 새것" guard도 우회한다.
- **Argo CD webhook으로 polling 3분을 없앤다.** Argo CD API를 인터넷에 열어야 한다. 지금 클러스터는 가정용 호스트라
  하지 않는다.
- **마이그레이션 없는 코드만 먼저 내보내고 마이그레이션 릴리스는 따로 낸다.** 마이그레이션을 전제로 짠 코드가 옛 스키마
  위에서 돌 수 있다. expand–contract를 모든 마이그레이션에 강제하기 전에는 받지 않는다.

## 출처

- merge queue 가용 범위: github/docs `data/reusables/gated-features/merge-queue.md`의 "available in any public repository
  owned by an organization"
- `GITHUB_TOKEN` 재귀 방지와 `workflow_dispatch`·`repository_dispatch` 예외: GitHub Actions 문서 "Triggering a workflow
  from a workflow". GitHub community [#25702](https://github.com/orgs/community/discussions/25702)에 인용돼 있다.
- build once, promote by digest: [Stéphane Robert — artifact promotion](https://www.stephane-robert.info/en/docs/github-actions/deploy/artifact-promotion/?formation=devsecops)
- Turborepo affected: [Constructing CI](https://turborepo.dev/docs/crafting-your-repository/constructing-ci)
- Argo Rollouts 분석: [Analysis & Progressive Delivery](https://argo-rollouts.readthedocs.io/en/stable/features/analysis/)
- Argo CD polling 기본 3분: [Argo CD FAQ](https://argo-cd.readthedocs.io/en/release-2.5/faq/)
- Image Updater write-back: [Applications](https://argocd-image-updater.readthedocs.io/en/stable/configuration/applications/)
- expand–contract: [Tim Wellhausen, Expand and Contract](https://www.tim-wellhausen.de/papers/ExpandAndContract/ExpandAndContract.html)
