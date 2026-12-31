<#
.SYNOPSIS
  빈 k3s 클러스터에 Argo CD와 단 하나의 bootstrap Secret을 올리고 저장소의 Application을 적용한다(EAT-50, #348).

.DESCRIPTION
  저장소가 진실이다. 여기서 하는 것은 Argo CD 설치, Infisical operator의 열쇠 하나를 넣는 일, 그리고
  infra/platform·infra/argocd의 Application 적용뿐이다. 나머지 Secret은 Infisical operator가 InfisicalSecret
  선언(infra/base/secrets.yaml)으로 만든다(ADR 0083).

  사람이 넣는 Secret은 하나다.
    eatbid/eatbid-infisical-operator  Infisical universal auth. operator가 나머지 비밀을 받아오는 열쇠라
                                      operator 자신이 만들 수 없다. 값은 Infisical <env>:/platform/kubernetes의
                                      INFISICAL_CLIENT_ID/SECRET이고, 이 스크립트를 돌리는 사람의 infisical
                                      CLI 로그인으로 읽는다.

  예전에는 넷을 더 넣었다. 지금 그 넷이 어디서 오는가:
    argocd/repo-eatbid   없앴다. 저장소가 public이라 Argo CD가 자격 없이 읽는다.
    ghcr-pull            InfisicalSecret(/runtime/ghcr). operator 이미지는 Docker Hub 공개라 이것 없이 뜬다.
    cloudflared-creds    InfisicalSecret(/runtime/cloudflared)
    eatbid-auth          InfisicalSecret(/runtime/auth)
  default ServiceAccount의 imagePullSecrets도 손으로 패치하지 않는다. infra/base/serviceaccount.yaml이 선언한다.

  빈 클러스터 순서(어긴 순서마다 2026-09·10에 실제로 멈췄다):
    1. Argo CD 설치
    2. operator 열쇠 Secret
    3. platform Application 적용, operator·Argo Workflows 첫 sync, operator Healthy 대기
    4. InfisicalSecret 선언을 Application보다 먼저 적용하고, 만들어질 Secret이 전부 생길 때까지 기다린다.
       migration Job은 sync-wave 1이지만 Argo는 InfisicalSecret이 Secret을 다 만들었는지 모른다.
       ghcr-pull이 늦으면 migration이 ImagePullBackOff, migrator Secret이 늦으면 CreateContainerConfigError다.
    5. 관측 Application 첫 sync(eatbid-observability·eatbid-r2 Secret을 읽는다)
    6. postgres만 먼저 적용하고 Ready 대기(migration은 DB가 있어야 한다)
    7. eatbid Application을 자동 sync 없이 적용. 데이터 이전 뒤 cutover에서 원본을 다시 적용한다.

.EXAMPLE
  pwsh -File .\infra\vm\Bootstrap-EatbidCluster.ps1 -RepoRoot F:\Project\eat-bid-service -TargetContext eatbid-next
  pwsh -File .\infra\vm\Bootstrap-EatbidCluster.ps1 -RepoRoot F:\Project\eat-bid-service -TargetContext eatbid-dev -Environment dev
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$TargetContext,
  [ValidateSet('prod', 'dev')][string]$Environment = 'prod',
  [string]$ArgoCdVersion = 'v3.5.1',
  [string]$InfisicalProjectId = '0d794ce1-e0e3-4e48-83ea-88f2f05f9a65',
  [string]$OperatorCredentialsPath = '/platform/kubernetes',
  [int]$SecretWaitSeconds = 300,
  [Parameter(Mandatory = $true)][string]$RepoRoot
)

$ErrorActionPreference = 'Stop'
# kubectl get이 내는 "not found"를 PowerShell 7.3+가 예외로 바꾸지 않게 한다(2026-10-10 EAT-322 실측).
$PSNativeCommandUseErrorActionPreference = $false

$overlay = Join-Path $RepoRoot "infra\envs\$Environment"
$applicationFile = Join-Path $RepoRoot "infra\argocd\$Environment.application.yaml"
$applicationName = if ($Environment -eq 'prod') { 'eatbid' } else { 'eatbid-dev' }

function Get-InfisicalValue([string]$Key) {
  $value = infisical secrets get $Key --env=$Environment --path=$OperatorCredentialsPath --projectId $InfisicalProjectId --plain 2>$null
  if (-not $value) { throw "Infisical ${Environment}:${OperatorCredentialsPath}에 $Key 가 없다. infisical login 상태와 경로를 확인한다." }
  return ($value | Select-Object -Last 1).Trim()
}

function Get-RenderedDocuments {
  $rendered = (kubectl kustomize $overlay) -join "`n"
  return $rendered -split "(?m)^---\s*$" | Where-Object { $_.Trim() }
}

kubectl --context $TargetContext get nodes | Out-Null

foreach ($ns in 'argocd', 'eatbid') {
  kubectl --context $TargetContext create namespace $ns --dry-run=client -o yaml | kubectl --context $TargetContext apply -f - | Out-Null
}

# 1. Argo CD는 upstream manifest를 버전 고정으로 설치한다.
# server-side apply인 이유: applicationsets CRD가 262144바이트 annotation 한도를 넘어 client-side apply가 거부한다.
kubectl --context $TargetContext -n argocd apply --server-side --force-conflicts -f "https://raw.githubusercontent.com/argoproj/argo-cd/$ArgoCdVersion/manifests/install.yaml" | Out-Null
kubectl --context $TargetContext -n argocd rollout status deploy/argocd-server --timeout=600s
kubectl --context $TargetContext -n argocd rollout status deploy/argocd-repo-server --timeout=600s

# 2. 유일한 bootstrap Secret. 값을 명령줄 인자로 넘기지 않고 stdin manifest로 넘긴다 — 인자는 프로세스 목록에
# 남는다. 이미 있으면 건드리지 않는다(회전은 docs/operations/infisical.md의 절차로 한다).
if (kubectl --context $TargetContext -n eatbid get secret eatbid-infisical-operator -o name 2>$null) {
  Write-Host 'secret eatbid/eatbid-infisical-operator 이미 있음'
} else {
  $operatorSecret = [ordered]@{
    apiVersion = 'v1'; kind = 'Secret'; type = 'Opaque'
    metadata   = [ordered]@{ name = 'eatbid-infisical-operator'; namespace = 'eatbid' }
    stringData = [ordered]@{
      clientId     = Get-InfisicalValue 'INFISICAL_CLIENT_ID'
      clientSecret = Get-InfisicalValue 'INFISICAL_CLIENT_SECRET'
    }
  }
  ($operatorSecret | ConvertTo-Json -Depth 4) | kubectl --context $TargetContext apply -f - | Out-Null
  $operatorSecret = $null
  Write-Host "secret eatbid/eatbid-infisical-operator 생성(Infisical ${Environment}:${OperatorCredentialsPath})"
}

# 3. platform(Argo Workflows·Infisical operator) → product 순서. product는 InfisicalSecret CRD를 쓴다.
kubectl --context $TargetContext apply -f (Join-Path $RepoRoot 'infra\platform\infisical-secrets-operator.application.yaml')
kubectl --context $TargetContext apply -f (Join-Path $RepoRoot 'infra\platform\argo-workflows.application.yaml')
kubectl --context $TargetContext apply -f (Join-Path $RepoRoot 'infra\platform\openobserve.application.yaml')
kubectl --context $TargetContext apply -f (Join-Path $RepoRoot 'infra\platform\fluent-bit.application.yaml')
kubectl --context $TargetContext apply -f (Join-Path $RepoRoot 'infra\platform\grafana.application.yaml')
# platform Application은 automated 정책이 없다(운영 승인 뒤 수동 sync가 설계). 첫 sync는 부트스트랩의 일부라
# 여기서 시작한다. Healthy 대기보다 앞에 있어야 한다 — 뒤에 두면 대기가 600초 뒤 실패한다(2026-09-10 EAT-129).
foreach ($app in 'infisical-secrets-operator', 'argo-workflows') {
  kubectl --context $TargetContext -n argocd patch application $app --type merge -p '{"operation":{"initiatedBy":{"username":"bootstrap"},"sync":{"prune":true}}}' | Out-Null
}
kubectl --context $TargetContext -n argocd wait application/infisical-secrets-operator --for=jsonpath='{.status.health.status}'=Healthy --timeout=600s | Out-Null

# 4. InfisicalSecret을 환경 overlay에서 렌더해 먼저 적용한다. base를 그대로 적용하면 dev 클러스터가 prod 값을
# 받는다(envSlug는 overlay가 바꾼다). Argo가 같은 manifest를 다시 관리하므로 중복 소유는 아니다.
$infisicalSecrets = Get-RenderedDocuments | Where-Object { $_ -match '(?m)^kind: InfisicalSecret$' }
if (-not $infisicalSecrets) { throw "$overlay 렌더에서 InfisicalSecret을 찾지 못했다" }
($infisicalSecrets -join "`n---`n") | kubectl --context $TargetContext apply -f - | Out-Null

$managedNames = $infisicalSecrets | ForEach-Object {
  if ($_ -match '(?ms)managedSecretReference:.*?secretName: (\S+)') { $Matches[1] }
}
$deadline = (Get-Date).AddSeconds($SecretWaitSeconds)
do {
  $missing = @($managedNames | Where-Object { -not (kubectl --context $TargetContext -n eatbid get secret $_ -o name 2>$null) })
  if ($missing.Count -eq 0) { break }
  Start-Sleep -Seconds 5
} while ((Get-Date) -lt $deadline)
if ($missing.Count -gt 0) {
  # 흔한 원인: Infisical 경로·키 누락(템플릿의 fail), operator identity 권한, 열쇠 오타.
  throw "InfisicalSecret이 Secret을 만들지 못했다: $($missing -join ', '). kubectl -n eatbid describe infisicalsecret <이름>의 조건을 본다."
}
Write-Host "InfisicalSecret이 만든 Secret $($managedNames.Count)개 확인"

# 5. 관측 화면 셋은 위에서 생긴 eatbid-observability·eatbid-r2를 읽으므로 그 뒤에 첫 sync를 건다(EAT-174).
foreach ($app in 'openobserve', 'fluent-bit', 'grafana') {
  kubectl --context $TargetContext -n argocd patch application $app --type merge -p '{"operation":{"initiatedBy":{"username":"bootstrap"},"sync":{"prune":true}}}' | Out-Null
}

# 6. migration Job은 DB가 있어야 하는데 postgres Deployment는 본 동기화가 만든다. 렌더된 manifest에서
# postgres Deployment·Service·PVC만 먼저 적용하고 Ready를 기다린다. Argo가 관리하는 것과 같은 manifest라 drift가 없다.
$postgresOnly = @(Get-RenderedDocuments | Where-Object {
    $_ -match '(?m)^kind: (Deployment|Service|PersistentVolumeClaim)$' -and $_ -match '(?m)^  name: (postgres|pgdata)$'
  })
if ($postgresOnly.Count -ne 3) { throw "postgres 리소스 셋을 렌더에서 찾지 못했다(찾은 수: $($postgresOnly.Count))" }
($postgresOnly -join "`n---`n") | kubectl --context $TargetContext apply -f - | Out-Null
kubectl --context $TargetContext -n eatbid rollout status deploy/postgres --timeout=600s

# 7. Application은 자동 sync 없이 적용한다. automated로 적용하면 첫 sync가 cloudflared를 즉시 띄워 같은 터널의
# 커넥터가 둘이 되고, 아직 server·web이 없는 새 클러스터로 간 요청이 traefik 503을 받는다(2026-09-10 EAT-129).
# 데이터 이전 뒤 cutover에서 원본 application.yaml(automated)을 다시 적용한다(docs/operations/k3s-hyperv-vm.md §5).
$application = kubectl create -f $applicationFile --dry-run=client -o json | ConvertFrom-Json
$application.spec.PSObject.Properties.Remove('syncPolicy')
($application | ConvertTo-Json -Depth 20) | kubectl --context $TargetContext apply -f - | Out-Null
Write-Host "$applicationName Application을 자동 sync 없이 적용했다. 데이터 이전 뒤 cutover에서 $applicationFile 을 다시 적용한다"

Write-Host "적용 완료. 확인: kubectl --context $TargetContext get application -n argocd"
Write-Host '다음: Migrate-EatbidPostgres.ps1 로 데이터를 옮기고, 그 뒤 cutover 절차(docs/operations/k3s-hyperv-vm.md)'
