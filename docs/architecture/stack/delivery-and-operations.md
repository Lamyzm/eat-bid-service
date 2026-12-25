---
id: STACK-DELIVERY-AND-OPERATIONS
status: active
canonical_for: delivery-pipeline-and-operations-stack-selection
last_reviewed: 2026-12-10
review_trigger: ci-release-lane-or-gitops-source-change
---

# Delivery and operations audit

Research was checked on 2026-08-29. “Foundation baseline” means the architectural
choice or repository capability already present; it does not represent production
evidence. Production gates below remain release-blocking until demonstrated.

## Current baseline

Dockerfiles exist for web, server, dataplane, and the Drizzle migration runner. Root
scripts use pnpm/Turborepo and dataplane uses uv. The target architecture selects
GitHub as the monorepo, Argo CD for deployment reconciliation, and Argo Workflows for
data work. ADR 0022 supersedes the SOPS+age delivery portion of ADR 0012 with Infisical,
while ADR 0012 still sets structured JSON logging, independent raw/DB backup,
and a restore drill as baseline decisions.

The repository now declares a delivery control chain in `.github/workflows/build.yml`:
frozen pnpm/uv installs, pinned Bun and uv executables, PostgreSQL 16 migration checks,
four images built from one full Git SHA, pre-push Trivy severity scanning and SPDX SBOM
generation, registry-digest resolution, and Cosign keyless signature plus SLSA v1/SPDX
attestations with exact issuer/workflow-identity verification. `infra/envs/prod` owns
the currently consumed image digests; the migration image has no invented
workload yet. These are repository-declared controls, not production evidence: this
branch has not run the GitHub workflow, published those images, or retained successful
scan, attestation, signature, and verification records. 저장소의 Argo CD Application manifest는 `deploy/prod`의 `infra/envs/prod`를
선언하지만, live cluster가 그 source로 전환됐는지는 별도 승인 절차의 결과이며 이 문서가 아니라
[main-authority-cutover.md](../../operations/main-authority-cutover.md)가 기록한다. The
repository also still lacks production evidence for Kubernetes compatibility, an OTel
collector, encrypted secret artifacts, dependency automation, or a completed restore
drill.

## Decision table

| Tool or method | Concrete Eatbid use | Official evidence checked 2026-08-29 | Disposition | Reason and exact review trigger |
|---|---|---|---|---|
| Docker, BuildKit, buildx | Build web/server/dataplane/migration images from digest-pinned bases and one full Git SHA | [Docker BuildKit](https://docs.docker.com/build/buildkit/), [buildx](https://docs.docker.com/build/building/multi-platform/) | Adopted | Four non-root image definitions and the matrix contract exist; review on a base digest, target-platform, or build-context change. |
| GitHub Actions | `main` push는 읽기 전용 `validate.yml`만, canonical annotated `release/v<semver>` tag push는 frozen TS/Python/migration gate 뒤 scan·SBOM·publish·Cosign sign/attest/verify·digest promotion을 실행한다 | [GitHub Actions documentation](https://docs.github.com/actions) | Adopted | ADR 0024대로 발행 경계는 tag다. GitHub Free에는 branch protection이 없으므로 protected-branch 실행을 완료 조건으로 삼지 않고, 성공한 release tag run 하나를 production evidence로 요구한다. permission·action·promotion 순서가 바뀔 때마다 재검토한다. |
| Argo CD | 저장소 Application manifest는 `deploy/prod`의 `infra/envs/prod`를 auto-sync하도록 선언돼 있다 | [Argo CD documentation](https://argo-cd.readthedocs.io/) | Adopted | manifest 전환과 live cluster apply는 별개다. 클러스터가 실제로 어느 source를 보는지는 [main-authority-cutover.md](../../operations/main-authority-cutover.md)의 승인 절차로만 바꾼다. product manifest가 승격되기 전에 재검토한다. |
| Argo Workflows | Run poll/reconcile/backfill/replay DAGs | [Argo Workflows documentation](https://argo-workflows.readthedocs.io/) | Adopted | Selected by ADR 0007; review when the first WorkflowTemplate is introduced. |
| Helm as Argo source | Package third-party/platform charts through Argo CD | [Argo Helm source](https://argo-cd.readthedocs.io/en/stable/user-guide/helm/) | Deferred | Use only where an upstream chart is the maintained source; trigger when installing a chart-based platform component. |
| Kustomize | Product overlay pins web/server/dataplane by immutable digest; base owns no image tag policy | [Kustomize](https://kustomize.io/) | Adopted | This repository control renders locally, but Argo CD still points at the legacy base; review when the product application is wired and whenever an image consumer is added or removed. |
| Kubernetes compatibility | Select and test a supported Kubernetes version for Argo/images | [Kubernetes version skew policy](https://kubernetes.io/releases/version-skew-policy/) | Required before production | No cluster version matrix is evidenced; trigger when choosing the production cluster/control-plane version. |
| Dependency automation | `.github/dependabot.yml`이 npm(pnpm)·uv·github-actions·docker를 주 1회(월 07:00 KST) 열고, minor·patch는 생태계마다 한 PR로 묶고 major는 따로 연다. cooldown 3일은 pnpm `minimumReleaseAge`(4,320분)와 같다. 열린 PR을 스스로 다시 맞추지 않고(`rebase-strategy: disabled`), 그 PR들의 `변경 검증`은 한 번에 하나만 돈다(#1432) | [Dependabot options reference](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference), [pnpm minimumReleaseAge](https://pnpm.io/10.x/settings#minimumreleaseage) | Adopted | #487. 자동 병합은 켜지 않고 CI가 판정한다. cooldown과 `minimumReleaseAge`가 어긋나거나 보안 갱신이 3일 지연에 막히면 재검토한다. |
| Merge sequencing | strict `main` 아래에서 총괄 세션이 `pnpm workflow:train`(`tools/agent-workflow/merge-train.mjs`)으로 자동 병합을 켠 초록 BEHIND PR을 한 번에 하나씩 최신화한다. `validate.yml`은 `merge_group`을 미리 받는다 | [Managing a merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue), [Troubleshooting required status checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks) | Adopted | ADR 0112, #577. 지금 쓰는 것은 열차다. merge queue는 조직 소유 저장소에서만 쓸 수 있어 저장소 이전을 사장님이 정한 뒤 켠다. 켜는 날 strict를 끈다. |
| Supply-chain pinning | 모든 제3자 Action을 전체 commit SHA와 `# vX.Y.Z` 주석으로 고정하고 `infra/tests/test_actions_pinning.py`가 강제한다. `validate.yml`의 `secret-scan`이 sha256으로 확인한 gitleaks로 매 PR 전체 이력을 잰다. 배포물 라이선스는 `THIRD_PARTY.md`(생성물)에 둔다 | [GitHub secure use of third-party actions](https://docs.github.com/en/actions/reference/security/secure-use#using-third-party-actions), [gitleaks](https://github.com/gitleaks/gitleaks), [pnpm licenses](https://pnpm.io/10.x/cli/licenses) | Adopted | #487. 오탐은 `.gitleaksignore`에 지문과 이유로만 더한다. 새 action을 더하거나 gitleaks 판을 올릴 때 재검토한다. |
| Vulnerability scanning | Pinned Trivy rejects HIGH/CRITICAL findings on the local full-SHA image before any push | [Trivy documentation](https://trivy.dev/latest/docs/) | Adopted | The repository-enforced order and versions are contract-tested, but production evidence is pending; require the first successful matrix run and retained scan evidence before production, then review on every base/dependency or policy change. |
| SBOM, provenance, signing | SPDX SBOM plus keyless Cosign signature and `slsaprovenance1`/`spdxjson` attestations on one resolved registry digest | [SLSA provenance](https://slsa.dev/spec/v1.0/provenance), [Sigstore Cosign](https://docs.sigstore.dev/cosign/) | Adopted | The portable repository control avoids the GitHub Enterprise Cloud requirement of `actions/attest` for a private repository and binds issuer, exact workflow identity, and digest. No signing or attestation has run on this branch. Public Sigstore/Rekor records expose repository/workflow identity, so accepting that disclosure is an explicit pre-merge operational/privacy gate; afterward require published signature/attestations and strict verification evidence before promotion is considered production-proven. |
| OpenTelemetry correlation | Correlate logs/traces/metrics with `run_id`, `observation_id`, `publication_id`, Git SHA | [OpenTelemetry specification](https://opentelemetry.io/docs/specs/otel/) | Required before production | ADR 0012 requires structured correlation; trigger before workflow/server production traffic. |
| Secret delivery | Infisical value authority; local `infisical run`; GitHub OIDC; Kubernetes Auth + ESO with explicit keys | [Infisical](https://infisical.com/docs/documentation/platform/secrets-mgmt/overview), [External Secrets](https://external-secrets.io/latest/provider/infisical/) | Required before production | Local tooling path is adopted. ADR 0022 forbids a parallel SOPS runtime source; prove scoped identities, etcd/RBAC controls and ESO reconciliation before any production credential is mounted. |
| Backup and restore drill | Restore raw and DB backups independently and measure RPO/RTO | [PostgreSQL backup](https://www.postgresql.org/docs/current/backup.html) | Required before production | ADR 0012 requires an actual drill; trigger before production data is accepted and after each backup-system change. |

## Rejected or deferred

Foundation does not claim production-proven CI/CD merely because the workflow contract
is committed. Helm remains deferred until a concrete upstream chart source is needed;
it is not a concurrent packaging authority with the existing Kustomize source.
Kubernetes CronJobs and an additional scheduler remain outside the data-work path
under ADR 0007.

## Review triggers

Before a target deployable is promoted, run the declared workflow on the protected
branch and retain evidence that every matrix image passed scan/SBOM, resolved one
registry digest, received both attestations and a keyless signature, passed strict
signature and attestation verification, and only then reached the product digest
commit. Before enabling that workflow for this private repository, explicitly approve
the repository/workflow identity disclosure recorded by public Sigstore/Rekor. Also verify
that Argo CD consumes the product application rather than the legacy base directly.
Production secret or data acceptance activates the still-open secret, observability,
compatibility, dependency-automation, and backup/restore gates. Restore-drill evidence
must include the artifact used, isolated target, elapsed recovery, and verified raw/DB
contents. Correlation fields must cross workflow, dataplane, server, and publication
logs; a field omitted at any handoff is a release-blocking defect.

## 운영 메모 — 이미지 취약점 게이트 사례 (2026-09-09)

로그인·계정 기능(`better-auth`)을 server 프로덕션 의존성에 넣자, better-auth의 선택적(optional)
peer `drizzle-kit`(→`esbuild`)이 런타임 이미지까지 딸려 들어가 `release/v0.1.24` 빌드가 Trivy
HIGH/CRITICAL 게이트에서 거부됐다. `esbuild 0.25.12`의 Go 바이너리(go1.23.12)에 crypto/tls
`CVE-2025-68121`(CRITICAL) 외 stdlib 취약점 22건, 그리고 nest가 끌어온 `multer 2.2.0`에 DoS
`CVE-2026-77037`(HIGH)이 걸렸다. 런타임 소스는 둘 다 직접 import하지 않는다(빌드·마이그레이션 도구).
루트 `pnpm.overrides`로 `esbuild` 0.28.2(go1.26.5로 빌드 확인)·`multer` 2.3.0을 고정해 소거하고
`release/v0.1.25` 태그로 재발행했다. 교훈: 프로덕션 의존성을 추가하면 그 optional peer가 런타임
이미지에 build 도구(및 취약한 네이티브 바이너리)를 끌고 올 수 있다. 릴리즈 전
`pnpm --filter @eatbid/server list <pkg> --prod --depth Infinity`로 실제 프로덕션 그래프를 확인하고,
필요하면 override로 패치 버전을 고정한다. `.trivyignore`로 스캔을 우회하지 않는다. 예외는 아래
2026-11-05 기록의 세 조건을 모두 만족할 때만 루트 `.trivyignore.yaml`에 둔다.

### 2026-10-07 — 아흐레 사이 공개된 취약점이 네 이미지를 모두 막았다 (EAT-302)

v0.1.59(9/28) 뒤 첫 릴리스 `release/v0.1.60`이 네 이미지 모두 게이트에서 거부됐다. 코드는 그대로였고 그사이
공개된 취약점이다 — web `next` 16.3.4(CRITICAL, next/og 원격 코드 실행)·`sharp`·전이 `proxy-addr`·`source-map-js`,
server·web·migration의 distroless debian13 `libssl3t64`, dataplane `urllib3`. 직접 의존성은 manifest를, 전이 둘은 루트
`pnpm.overrides`의 하한(`^`)을, 기반 이미지는 고정 digest를 올렸다. 전이 의존성에 `pnpm update --depth Infinity`를
쓰면 같은 사슬의 빌드 도구(terser·acorn 등)까지 함께 올라가 긴급 수정의 범위가 넓어지므로 override 하한으로 좁혔다.
교훈: 릴리스가 뜸하면 그 사이 공개분이 한꺼번에 쌓여 급한 수정의 발목을 잡는다. 이번에는 매시간 Postgres가 쫓겨나는
장애(EAT-301)의 수정이 이것 때문에 운영에 닿지 못했다.

### 2026-11-05 — 고칠 판이 없는 기반 이미지 zlib가 세 이미지를 막았다 (EAT-374)

`release/v0.1.89`가 server·web·migration 모두 Trivy 게이트에서 거부됐다. 원인은 distroless nodejs24-debian13의
시스템 `zlib1g` 1:1.3.dfsg+really1.3.1-1+b1에 걸린 CVE-2026-76844(HIGH, `gz_write` 실패 뒤 힙 넘침)다. Debian은
sid만 고쳤고 trixie에는 고친 판이 없으며 최신 distroless digest도 같은 판이라 이전처럼 digest를 올려 풀 수 없었다.
Node 바이너리는 `libz.so`를 링크하지 않고(readelf NEEDED 확인) 내장 zlib 1.3.2.1을 쓴다.

그래서 처음으로 예외를 하나 두었다. 예외 조건은 셋이다. (1) 고친 판이 upstream 배포판·기반 이미지 어디에도 없다.
(2) 런타임이 그 코드를 싣거나 부르지 않음을 실제로 확인했다. (3) 항목마다 이유와 31일 안의 만료일을 단다.
`infra/tests/test_build_contract.py`가 (3)을 강제하고 만료가 지나면 Trivy가 다시 막는다. `ignore-unfixed`처럼
한 부류를 통째로 끄는 설정은 쓰지 않는다. 만료(2026-11-19) 전에 trixie 수정판이 나오면 digest를 올리고 항목을 지운다.

### 2026-11-17 — 같은 zlib에 새 취약점, digest 상향으로 예외까지 지웠다 (#230)

`release/v0.1.91`이 server·web·migration 모두 Trivy 게이트에서 거부됐다. 같은 `zlib1g` 1:1.3.dfsg+really1.3.1-1+b1에
CVE-2026-85091(HIGH, `gz_vacate` 힙 넘침)이 새로 걸렸다. 이번에는 trixie에 고친 판 `1:1.3.dfsg+really1.3.1-1+deb13u1`이
나왔고 최신 distroless nodejs24-debian13 digest(`sha256:6abfcb36…`)가 그 판을 싣는다. 로컬 Trivy 0.73.0으로 그
digest를 HIGH·CRITICAL 스캔해 예외 없이 0건임을 확인하고(CVE-2026-76844도 함께 고쳐짐) 세 Dockerfile의 런타임 digest를
올리고 `.trivyignore.yaml`의 항목을 지웠다. 예외는 만료 이틀 전에 기한 안에서 풀렸다.

### 2026-12-10 — libc6 취약점, 예외를 두려다 같은 날 나온 digest로 풀었다 (#493)

`release/v0.1.125`가 server·web·migration·dataplane-learn 네 이미지 모두 Trivy 게이트에서 거부됐다. 원인은
distroless debian13 기반의 `libc6` 2.41-12+deb13u5에 걸린 CVE-2026-136270이다. Debian은 trixie-security
(DSA-6693-1, `2.41-12+deb13u6`)에서 고쳤지만 그때 distroless digest는 아직 deb13u5여서 조건 (1)이 애매했다.
악용에 setuid(AT_SECURE) 프로그램이 필요하고 distroless nonroot에는 그런 프로그램이 없다는 판단으로 사용자가
7일 예외를 승인했지만, 예외를 쓰기 직전 다시 보니 같은 날 나온 nodejs24-debian13(`sha256:5fdb66b6…`)과
cc-debian13(`sha256:14722696…`)이 이미 deb13u6을 싣고 있었다(레지스트리에서 amd64 층의 `status.d/libc6`를 직접 읽어 확인).
그래서 예외 없이 네 Dockerfile의 digest만 올렸다. 교훈: 예외를 쓰기 직전에 최신 digest를 한 번 더 확인한다.
몇 시간 사이에 조건 (1)이 깨질 수 있다.

### 2026-12-23 — glibc CP1255 취약점, 고칠 판이 없어 만료 있는 예외를 두었다 (#1229)

모든 PR의 이미지 스캔 넷(web·server·migration·dataplane-learn)이 distroless debian13의 `libc6` 2.41-12+deb13u6에 걸린
CVE-2026-146838(HIGH)로 막혔다. Trivy가 잡은 것은 이 하나뿐이다. `MB_CUR_MAX`가 CP1255 문자 집합에서 1로 잘못 잡혀,
`wcrtomb`·`wcsrtombs`의 출력 버퍼를 `MB_CUR_MAX`로 잡는 프로그램이 넘침을 낼 수 있다. 이 문자 집합을 쓰는 locale은
yi_US 하나다.

- 조건 (1): Debian tracker에서 trixie·trixie-security 모두 vulnerable이고 `[trixie] - glibc <no-dsa> (Minor issue)`다.
  첫 수정은 unstable 2.43-10이고 지금 forky/sid는 2.44-6이다. trixie-proposed-updates도 deb13u6이다. 예외를 쓰기 직전 레지스트리의 최신 nodejs24-debian13·cc-debian13 digest를 다시 봤고,
  지금 쓰는 `sha256:5fdb66b6…`·`sha256:14722696…`와 같으며 libc6도 deb13u6이었다.
- 조건 (2): 결함은 locale 자료(`localedata/charmaps/CP1255`의 `<mb_cur_max>`)에 있다. upstream 수정 커밋 `622b721b`도
  그 한 줄만 바꾸고 libc 바이너리와 gconv 모듈은 건드리지 않는다. 두 바탕 이미지와 dataplane-learn 운영 이미지
  (`sha256:9200e4f7…`, v0.1.343)를 받아 `docker export`로 직접 봤다. 컴파일된 locale 자료(`/usr/lib/locale`,
  `locale-archive`, `/usr/share/i18n`)가 없고 이미지 설정에 `LANG`·`LC_*`가 없어 C locale로만 돈다. iconv용
  `gconv/CP1255.so`는 있지만 locale 자료 없이는 yi_US를 고를 수 없어 이 결함에 닿지 않는다.
  web·server·migration은 비공개 패키지라 같은 바탕 digest와 Dockerfile 런타임 단계(바탕 위에 `/app`만 더하고
  `LANG`·`LC_*`를 정하지 않음)로 확인했다.
- 조건 (3): `.trivyignore.yaml`에 이 CVE 하나만, 만료 2027-01-20으로 두었다. severity·`ignore-unfixed`는 그대로다.
  만료 전에 trixie 수정판이나 그 판을 실은 distroless digest가 나오면 digest를 올리고 항목을 지운다(재검토 #1230).
  이 PR CI에서 이미지 스캔 다섯이 모두 통과해, 이 예외 밖에 HIGH·CRITICAL이 없음을 확인했다.
