---
id: MAIN-AUTHORITY-CUTOVER
status: active
canonical_for: main-branch-authority-and-release-tag-publication
last_reviewed: 2026-12-21
review_trigger: build-trigger-argo-source-or-default-branch-change
---

# main 권위 전환과 release tag 발행 runbook

## 1. 결론

코드 권위는 `main`, 발행 권위는 불변 annotated tag `release/v<MAJOR>.<MINOR>.<PATCH>` 하나다.
근거는 [ADR 0024](../adr/0024-free-github-tag-gated-publication.md)이며 실행 계약은
[`docs/superpowers/plans/2026-09-01-main-authority-migration.md`](../superpowers/plans/2026-09-01-main-authority-migration.md)다.

`main` push와 pull request는 읽기 전용 `validate.yml`만 실행하고 image를 발행하지 않는다.
`workflow_dispatch`는 build workflow에 존재하지 않는다.

## 2. 남는 위험

**이 절의 전제는 2026-09-12에 사라졌다.** 저장소를 공개로 바꾸면서(EAT-191) ruleset과 required check를
서버가 강제할 수 있게 됐고, [ADR 0050](../adr/0050-verification-authority-and-merge-gate.md)이 그것을
결정으로 올렸다. 아래 세 줄은 이제 완료 조건으로 주장할 수 있다.

- 서버가 강제하는 protected `main`
- required pull request와 required status check
- 직접 push·force-push·삭제 금지

`master` write freeze는 여전히 주장하지 않는다. `master`는 복구 기준이며 publication 권위가 아니다.

기계가 `main`에 쓰는 경로는 남기지 않았다. 릴리스 promote는 digest를 `deploy/prod`에 쓰고 Argo CD가
그 ref를 본다. 발행은 여전히 tag를 만들어야만 시작된다.

`validate.yml`이 실제로 무엇을 검사하는지, 그리고 그 `validate.yml`이 `main` push에서 실패하면 무엇을
하는지는 [`ci-gate-failure-response.md`](ci-gate-failure-response.md)가 권위 문서다.

`master`와 `rollback/pre-main-cutover-2026-09-01` tag는 관찰 기간이 끝나도 자동으로 지우지 않는다.

## 3. A0 전환 (한 번만 수행)

전환 전에 read-only 조회로 승인 대상 SHA를 먼저 고정한다. clean worktree, remote `master` 존재,
local/remote rollback tag 부재, remote `main` 부재 중 하나라도 다르면 mutation 없이 중단한다.

```powershell
function Assert-Native($Step, $Code) { if ($Code -ne 0) { throw "$Step 실패(exit=$Code)" } }
$RollbackTag = "rollback/pre-main-cutover-2026-09-01"
$Status = git status --porcelain=v1; Assert-Native "worktree 조회" $LASTEXITCODE
if ($Status) { throw "worktree가 clean하지 않음" }
$ApprovedLocalMain = git rev-parse HEAD; Assert-Native "local main SHA 조회" $LASTEXITCODE
$ApprovedRemoteMaster = (git ls-remote origin refs/heads/master -split '\s+')[0]
git merge-base --is-ancestor $ApprovedRemoteMaster $ApprovedLocalMain; Assert-Native "조상 관계 검증" $LASTEXITCODE
$RemoteRefs = @(git ls-remote origin refs/heads/main "refs/tags/$RollbackTag")
if ($RemoteRefs.Count -ne 0) { throw "생성 대상 remote ref가 이미 존재함" }
[pscustomobject]@{ RemoteMaster=$ApprovedRemoteMaster; LocalMain=$ApprovedLocalMain }
```

**승인 gate 1.** 위 두 SHA를 사용자에게 제시하고 승인을 받는다. 승인 뒤에는 조회 결과로 변수를
다시 만들지 않고 승인 화면의 literal 값만 복사한다.

승인 뒤 현재 값이 승인 값과 exact equality인지 다시 확인하고, 승인된 remote `master` SHA로
annotated rollback tag를 만든 뒤 tag object type과 peel을 검증한다. 그 다음에만 push한다.

```powershell
git tag --annotate $RollbackTag $ApprovedRemoteMaster --message "main 전환 전 원격 master 복구 기준점"
if ((git cat-file -t "refs/tags/$RollbackTag") -ne 'tag') { throw "annotated tag가 아님" }
if ((git rev-parse "refs/tags/$RollbackTag^{}") -ne $ApprovedRemoteMaster) { throw "peel 불일치" }
git push origin "refs/tags/$RollbackTag"
git push origin "${ApprovedLocalMain}:refs/heads/main"
```

**승인 gate 2.** 현재 default branch를 제시하고 승인을 받은 뒤에만 전환한다.

```powershell
gh repo edit Lamyzm/eat-bid-service --default-branch main
git remote set-head origin --auto
if ((git symbolic-ref refs/remotes/origin/HEAD) -ne 'refs/remotes/origin/main') { throw "origin/HEAD가 main이 아님" }
```

**성공 판정.** rollback tag가 annotated이고 peel이 전환 전 remote `master`, `refs/heads/main`이 승인한
local SHA, default branch가 `main`, `refs/heads/master`가 원래 SHA로 그대로 존재한다.

## 4. release tag 발행

발행 전에 전체 gate를 로컬에서 통과시킨다. 하나라도 실패하면 승인 요청도 tag 생성도 하지 않는다.

```powershell
fnm exec --using=24.20.0 pnpm architecture:check
fnm exec --using=24.20.0 pnpm test
fnm exec --using=24.20.0 pnpm build
uv run --project apps/dataplane pytest infra/tests -q
```

그 다음 clean tree, local/remote `main` 일치, local/remote tag 부재를 확인하고 tag 이름과 release
commit을 고정한다. tag 이름은 `^release/v[0-9]+\.[0-9]+\.[0-9]+$`를 만족해야 한다.

```powershell
$ReleaseTag = "release/v<MAJOR>.<MINOR>.<PATCH>"
$ApprovedReleaseCommit = (git ls-remote origin refs/heads/main -split '\s+')[0]
if ((git rev-parse HEAD) -ne $ApprovedReleaseCommit) { throw "local/remote main 불일치" }
if (@(git ls-remote origin "refs/tags/$ReleaseTag").Count -ne 0) { throw "remote release tag가 이미 존재함" }
[pscustomobject]@{ ReleaseTag=$ReleaseTag; ReleaseCommit=$ApprovedReleaseCommit }
```

**승인 gate 3.** tag 이름과 release commit을 제시하고 승인을 받는다.

```powershell
git tag --annotate $ReleaseTag $ApprovedReleaseCommit --message "eatbid $ReleaseTag 릴리즈"
if ((git cat-file -t "refs/tags/$ReleaseTag") -ne 'tag') { throw "annotated tag가 아님" }
if ((git rev-parse "refs/tags/$ReleaseTag^{}") -ne $ApprovedReleaseCommit) { throw "peel 불일치" }
git push origin "refs/tags/$ReleaseTag"
```

lightweight tag는 preflight가 거부한다. `git tag`를 `--annotate` 없이 쓰지 마라.

## 5. 발행 증거 확인

workflow가 끝나면 다음 다섯 가지가 모두 같은 release commit에서 파생됐는지 확인한다.

| 증거 | 확인 대상 |
|---|---|
| workflow identity | run의 `workflow_ref`가 `.github/workflows/build.yml@refs/tags/<release tag>` |
| preflight | `resolve-release-commit`이 낸 commit이 승인한 release commit |
| Cosign | 세 verify step이 anchored identity regexp로 통과 |
| SLSA | predicate의 `gitCommit`이 release commit, `workflow.ref`가 tag ref |
| promotion | promote commit의 parent가 release commit, `main`에 normal push |

`main` push나 `workflow_dispatch`로 시작된 publication run이 존재하지 않아야 한다. build workflow에
그 trigger 자체가 없으므로 하나라도 보이면 workflow가 변조된 것이다.

## 6. cluster Argo 전환

repository의 `infra/argocd/application.yaml`을 커밋하는 것과 클러스터의 Application을 바꾸는 것은
서로 다른 단계다. apply 전에 context·namespace·diff를 조회해 고정한다.

```powershell
$ApprovedContext = kubectl config current-context
$ApprovedDiff = @(kubectl diff --filename infra/argocd/application.yaml 2>&1)
$DiffBytes = [Text.Encoding]::UTF8.GetBytes(($ApprovedDiff -join "`n"))
[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($DiffBytes))
```

**승인 gate 4.** context와 diff hash를 제시하고 승인을 받은 뒤, 같은 값이 유지되는지 재확인하고
apply한다.

```powershell
kubectl apply --server-side --field-manager=eatbid-main-cutover --filename infra/argocd/application.yaml
```

migration은 PreSync hook이므로 첫 sync 전에 `pgdata` snapshot 또는 `pg_dump`를 확보한다.
두 CronWorkflow는 `spec.suspend: true`를 유지하므로 이 apply만으로 수집이 시작되지는 않는다.

## 7. rollback

기존 tag를 옮기거나 덮어쓰지 않는다. 잘못된 발행은 새 semver tag로 정정한다.

| 되돌릴 대상 | 방법 |
|---|---|
| cluster Argo source | `infra/argocd/application.yaml`을 이전 source로 되돌려 같은 승인 절차로 apply |
| 제품 digest | 이전 릴리스의 digest 커밋으로 `deploy/prod`를 되돌린다. `main`은 건드리지 않는다 |
| GitHub default branch | `gh repo edit Lamyzm/eat-bid-service --default-branch master` |
| 코드 기준점 | `rollback/pre-main-cutover-2026-09-01` tag가 가리키는 전환 전 remote `master` commit |

rollback은 조회와 dry-run으로 먼저 rehearsal하고, 실제 mutation은 같은 승인 gate를 다시 거친다.

## 8. 운영 시험이 필요한 마이그레이션

운영 시험이 필요한 마이그레이션은 병합 **전에** 운영에서 되감기 시험을 하고, 그 기록을 저장소 파일
`packages/db/migration-rehearsals/<마이그레이션 폴더>.json`으로 같은 PR에 담는다([ADR 0130](../adr/0130-release-migrations-from-rehearsal-records.md),
ADR 0119 결정 3). 병합 뒤 자동 릴리스([ADR 0091](../adr/0091-migrations-retry-locks-and-release-automatically.md))는 그 커밋의 tree에 든
기록을 읽어, 잠금·훑기 문장을 사람 태그 없이 낸다.

시험이 필요한 문장은 판정기(`tools/agent-workflow/migration-safety.mjs`)가 정하고 종류를 붙인다.

| 종류 | 문장 | 기록이 맞으면 |
|---|---|---|
| 잠금·훑기 | 큰 표의 색인·제약 추가·제약 확인·`SET NOT NULL`·제약 붙은 열, 표를 다시 쓰는 열(serial·identity·generated·휘발성 기본값), 큰 표를 읽어 넣기 | 한 릴리스에서 푸는 기록의 문장 실행 시간 합이 2초 이하면 자동 릴리스 |
| 사람 | 지우기, 이름·타입 바꾸기, 행 고치기·지우기(WITH 절·하위 질의에 숨은 것 포함), 마이그레이션 함수를 부르는 행 쓰기·기존 표의 기본값·CHECK·색인 식, 권한 회수, 함수 교체, 기존 표 트리거, 새 extension, 판정 불가 | 병합은 되지만 자동 릴리스가 멈추고 사람이 `workflow:tag`로 낸다 |

한 마이그레이션에 두 종류가 섞이면 그 마이그레이션은 사람이 낸다.

1. **CI가 알려 준다.** PR의 `운영 마이그레이션 시험 증거` job이 그 PR에서 새로 더한 마이그레이션을 판정한다. 시험이 필요한 문장이 있는데
   커밋된 기록이 없거나 틀리면, 이유와 만들 명령을 로그에 남기고 실패한다. `pnpm workflow:pr`도 같은 판정으로 원격에 닿기 전에 멈춘다.
2. **시험 스크립트를 만든다.** 앞 마이그레이션이 아직 운영에 없고 뒤 것이 그것에 기대면 둘 다 적는다. 적은 순서와 무관하게 적용
   순서(폴더 이름순)로 돌린다. 폴더를 빼면 이 가지가 새로 더한 마이그레이션 전부다. 스크립트와 출력은 저장소 밖 임시 폴더에 둔다
   (저장소 안에 두면 커밋될 수 있다).

   ```bash
   T="$(mktemp -d)"
   pnpm workflow:migration-rehearsal -- script 20261220114652_results_others_opened_index > "$T/rehearsal.sql"
   ```

   스크립트는 한 트랜잭션에서 `lock_timeout` 2초, `statement_timeout` 10초, `set local role eatbid_migrator`로 마이그레이션 SQL을 차례로
   돌리고 `rollback`으로 끝난다. `ON_ERROR_STOP`이라 오류가 나면 그 자리에서 멈추고 연결이 끊기며 되감긴다. 운영 DB에 남는 것은 없다.
   SQL에 `COMMIT`·`BEGIN`·`SAVEPOINT`가 있으면 시험이 커밋될 수 있어 스크립트를 만들지 않는다. 시험도 운영 표에 같은 잠금을 쥐므로
   문장 하나를 10초로 묶는다. 사람이 낼 긴 문장(표 다시 쓰기)을 재야 하면 `--statement-timeout 5min`처럼 늘리고 사용자가 적은 시각에 돌린다.
3. **운영에서 돌린다.** 운영 DB에 닿는 명령이라 운영 명령 hook이 사람에게 묻는다. 출력은 stderr까지 모두 받고, `psql -q`는 쓰지 않는다
   (ROLLBACK 줄이 사라진다).

   ```bash
   kubectl --context eatbid-prod -n eatbid exec -i deployment/postgres -- psql -U eatbid -d eatbid -f - < "$T/rehearsal.sql" > "$T/rehearsal.out" 2>&1
   ```

4. **출력에서 기록을 쓴다.** 역할이 `eatbid_migrator`인지, BEGIN으로 시작했는지, 오류나 도중에 끝난 트랜잭션이 없는지, 마이그레이션마다
   끝 표식과 문장 시간 줄(`Time: … ms`)이 있는지, 같은 마이그레이션이 두 번 나오지 않는지, 마지막이 ROLLBACK인지, 시험한 SQL이 지금
   파일과 같은지를 확인하고 나서 기록 파일을 쓴다. 하나라도 어긋나면 쓰지 않고 까닭을 보인다.

   ```bash
   pnpm workflow:migration-rehearsal -- record "$T/rehearsal.out"
   ```

   기록의 `statementsMs`는 그 마이그레이션 문장들의 실행 시간 합이다. 이번 릴리스의 잠금·훑기 기록을 모두 더해 2초를 넘으면 자동 릴리스가
   멈춘다. 그럴 때는 나눠 낸다(제약은 `NOT VALID`로 더하고 `VALIDATE CONSTRAINT`를 따로, backfill은 마이그레이션 밖에서).
5. **기록을 커밋한다.** 기록 파일을 마이그레이션과 같은 PR에 커밋해 push하면 CI가 다시 돈다. 시험한 뒤 SQL을 고치면 해시가 달라 CI가
   막는다. 다시 시험한다. 폴더 이름만 바뀌었으면(`drizzle-kit generate`로 다시 만들어 시각만 바뀐 경우) 해시가 같으므로 기록 파일 이름만
   따라 바꾼다.
6. **병합 뒤에는 기다리지 않는다.** `release-on-merge.mjs`가 그 커밋의 tree에서 기록을 읽어 잠금·훑기 문장을 보류 사유에서 빼고, 릴리스 요약에
   `운영 시험 기록으로 보류하지 않음`을 남긴다. 적용은 지금처럼 migration Job이 잠금 재시도로 한다.

**보류됐을 때.** 기록 없이 main에 들어온 잠금·훑기 문장이 보류 issue를 열었으면, 위 2~5를 하고 기록 파일만 더하는 PR을 낸다. 그 PR의 병합이
자동 릴리스를 다시 돌려 직전 태그 이후 변경을 모두 낸다. 사람 태그도 workflow 수동 실행도 필요 없다. 릴리스가 나가면 자동 릴리스가 열린
보류 issue에 그 태그를 남기고 닫는다. 사람이 낼 문장이나 문턱 초과로
보류됐으면 runtime-and-deployment "사람이 내는 마이그레이션 릴리스" 절차대로 사람이 `pnpm workflow:tag`로 낸다.

시험으로 풀 수 없는 것도 있다. 이미 main에 있는(릴리스된) 마이그레이션을 고친 것과 SQL을 읽지 못한 것이다. 시험한 SQL과 운영에 적용될
SQL이 같다는 보장이 없어 PR이 늘 실패한다. 마이그레이션을 고치지 말고 새 마이그레이션을 더한다.
