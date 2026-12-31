<#
.SYNOPSIS
  손으로 넣은 Secret과 Infisical operator가 같은 선언으로 만들 Secret이 같은 값인지 값을 찍지 않고 대조한다(#348).

.DESCRIPTION
  operator는 같은 이름의 Secret이 있으면 data를 통째로 바꿔 쓴다. 그래서 InfisicalSecret이 운영 Secret을
  넘겨받기 전에(= PR 병합 전에) Infisical에 넣은 값이 지금 도는 값과 같은지 확인해야 한다.

  하는 일: 환경 overlay에서 대상 InfisicalSecret을 렌더해 이름만 `<이름>-handover-probe`로 바꿔 적용하고,
  operator가 만든 probe Secret과 운영 Secret을 키별로 비교한 뒤 probe 둘(InfisicalSecret·Secret)을 지운다.
  운영 Secret은 읽기만 한다.

  비교 규칙:
    .dockerconfigjson  ghcr.io 항목의 사용자 이름과 비밀번호만 본다(JSON 공백·키 순서는 다를 수 있다)
    credentials.json   JSON으로 읽어 AccountTag·TunnelID·TunnelSecret을 본다
    그 밖의 키         바이트가 같은지 본다
  값은 SHA-256 비교로만 다루고 화면에 내지 않는다.

  클러스터에 probe를 만들고 지우는 쓰기이므로 사람이 실행한다.

.EXAMPLE
  pwsh -File .\infra\vm\Test-EatbidSecretHandover.ps1 -Context eatbid-prod -RepoRoot (Get-Location).Path
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$Context,
  [ValidateSet('prod', 'dev')][string]$Environment = 'prod',
  [string[]]$Names = @('eatbid-auth', 'ghcr-pull', 'cloudflared-creds'),
  [int]$WaitSeconds = 120,
  [Parameter(Mandatory = $true)][string]$RepoRoot
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false

function Get-Hash([byte[]]$Bytes) {
  return [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($Bytes))
}

function Get-SecretData([string]$Name) {
  $json = kubectl --context $Context -n eatbid get secret $Name -o json 2>$null
  if (-not $json) { return $null }
  $result = @{}
  foreach ($property in ($json | ConvertFrom-Json).data.PSObject.Properties) {
    $result[$property.Name] = [Convert]::FromBase64String($property.Value)
  }
  return $result
}

function Get-Fingerprint([string]$Key, [byte[]]$Bytes) {
  $text = [Text.Encoding]::UTF8.GetString($Bytes)
  switch ($Key) {
    '.dockerconfigjson' {
      $entry = ($text | ConvertFrom-Json).auths.'ghcr.io'
      $user = $entry.username; $password = $entry.password
      if (-not $user -and $entry.auth) {
        $user, $password = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($entry.auth)) -split ':', 2
      }
      return Get-Hash ([Text.Encoding]::UTF8.GetBytes("$user`n$password"))
    }
    'credentials.json' {
      $parsed = $text | ConvertFrom-Json
      return Get-Hash ([Text.Encoding]::UTF8.GetBytes("$($parsed.AccountTag)`n$($parsed.TunnelID)`n$($parsed.TunnelSecret)"))
    }
    default { return Get-Hash $Bytes }
  }
}

$rendered = ((kubectl kustomize (Join-Path $RepoRoot "infra\envs\$Environment")) -join "`n") -split "(?m)^---\s*$"
$failed = $false

foreach ($name in $Names) {
  $probe = "$name-handover-probe"
  $document = $rendered | Where-Object { $_ -match '(?m)^kind: InfisicalSecret$' -and $_ -match "(?m)^  name: $([regex]::Escape($name))$" }
  if (-not $document) { throw "$name InfisicalSecret을 렌더에서 찾지 못했다" }
  # metadata.name(들여쓰기 2)과 managedSecretReference.secretName(들여쓰기 4)만 바꾼다. credentialsRef의
  # secretName(들여쓰기 8)은 operator 열쇠라 그대로 둔다.
  $probeDocument = $document -replace "(?m)^  name: $([regex]::Escape($name))$", "  name: $probe" `
    -replace "(?m)^    secretName: $([regex]::Escape($name))$", "    secretName: $probe"
  $probeDocument | kubectl --context $Context apply -f - | Out-Null

  try {
    $deadline = (Get-Date).AddSeconds($WaitSeconds)
    do {
      $probeData = Get-SecretData $probe
      if ($probeData) { break }
      Start-Sleep -Seconds 3
    } while ((Get-Date) -lt $deadline)
    if (-not $probeData) {
      Write-Host "[$name] probe Secret이 생기지 않았다. Infisical 경로·키·operator 권한을 본다:"
      kubectl --context $Context -n eatbid get infisicalsecret $probe -o jsonpath='{range .status.conditions[*]}{.type}={.status} {.message}{"\n"}{end}'
      $failed = $true
      continue
    }

    $live = Get-SecretData $name
    if (-not $live) { Write-Host "[$name] 운영 Secret이 없다. 넘겨받을 것이 없으니 비교를 건너뛴다"; continue }

    foreach ($key in ($probeData.Keys | Sort-Object)) {
      if (-not $live.ContainsKey($key)) { Write-Host "[$name] $key : 운영 Secret에 없는 키"; $failed = $true; continue }
      $same = (Get-Fingerprint $key $live[$key]) -eq (Get-Fingerprint $key $probeData[$key])
      Write-Host "[$name] $key : $(if ($same) { '일치' } else { '불일치' })"
      if (-not $same) { $failed = $true }
    }
    foreach ($key in ($live.Keys | Where-Object { -not $probeData.ContainsKey($_) })) {
      # 넘겨받으면 이 키는 사라진다. 소비자가 읽지 않는 키인지 사람이 확인한다(예: eatbid-auth의 BETTER_AUTH_URL).
      Write-Host "[$name] $key : 운영 Secret에만 있는 키(넘겨받으면 사라진다)"
    }
  } finally {
    kubectl --context $Context -n eatbid delete infisicalsecret $probe --ignore-not-found | Out-Null
    kubectl --context $Context -n eatbid delete secret $probe --ignore-not-found | Out-Null
  }
}

if ($failed) { Write-Host '결과: 불일치가 있다. Infisical 값을 고친 뒤 다시 돌린다. 이 상태로 병합하지 않는다'; exit 1 }
Write-Host '결과: 전부 일치. 병합해도 운영 Secret 값은 바뀌지 않는다'
