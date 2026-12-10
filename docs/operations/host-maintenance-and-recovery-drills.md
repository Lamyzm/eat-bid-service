---
id: HOST-MAINTENANCE-AND-RECOVERY-DRILLS
status: draft
canonical_for: monthly-host-patch-and-recovery-drill-schedule
last_reviewed: 2026-12-10
review_trigger: adr-0103-accepted-host-move-cnpg-cutover-or-drill-result
---

# 운영 호스트 정기 점검·패치·복구 리허설·상황별 갈래 (초안)

> **초안이다.** [ADR 0103](../adr/0103-single-host-operations-baseline-before-customers.md)이 Proposed이고, 이 문서가 기대는 장치 몇 개가
> 아직 없다. 표에 **(S번호, 아직 없음)**이라고 적힌 것이 그것이며 번호는
> [계획서](../superpowers/plans/2026-12-10-ops-resilience-before-customers.md) §5의 구현 단위다. 승인되고 장치가 생기면 status를 active로
> 바꾸고, 첫 회를 돈 뒤 명령과 소요 시간을 실측으로 고친다. 데이터 리허설 명령과 기록 표는 계속
> [`backup-and-restore.md`](backup-and-restore.md)가 소유한다. 사고 첫 10분은 [`incident-runbook.md`](incident-runbook.md)가 소유하고,
> 이 문서 §3은 그 다음의 상황별 갈래다.

## 0. 시작하기 전에 손에 있어야 할 것

장애는 새벽에 노트북 한 대로 맞는다고 가정한다. 아래가 없으면 §3의 어느 갈래도 끝까지 못 간다.

| 무엇 | 어디에 적혀 있나 |
|---|---|
| 호스트·VM 접속(Tailscale 주소, ssh 계정, 키) | 비공개 장부. 저장소가 공개라 값은 적지 않고, [`accounts-and-secrets.md`](accounts-and-secrets.md) §1에 위치만 적는다 **(S0, 아직 없음 — 지금은 개인 메모)** |
| Cloudflare·Infisical·GitHub·Healthchecks.io 로그인과 2단계 인증 기기 | 같은 표에 위치만 **(S0)** |
| 암호화 사본을 푸는 열쇠, 복구 코드 | 오프라인 봉인 문서(Infisical 밖) **(S0)** |
| R2 읽기 자격(클러스터 없이) | Infisical `prod:/runtime/dataplane/r2`([`backup-and-restore.md`](backup-and-restore.md) §3의 `infisical run` 명령) |
| 노트북 준비물 | PowerShell 7(`pwsh`), kubectl, rclone(또는 Docker), Infisical CLI, ssh 키 |

## 1. 일정 한 장

| 주기 | 언제 | 무엇 | 걸리는 시간 | 빠지면 |
|---|---|---|---|---|
| 매주 | 일요일 04시 Windows 예약 설치(§2 (나)) | 호스트 패치 | 재시작 약 6분, 다음 날 아침 확인 | 월간 점검표 |
| 달마다 | 매월 첫 주 평일 낮 | §4.1 데이터 리허설 + §5 용량 점검 | 약 1시간 10분 | 기대 검사 경보: 마지막 데이터 리허설 35일 초과 **(S2, 아직 없음)** |
| 분기마다 | 1·4·7·10월 셋째 주 | §4.2 전체 리허설(cold standby) | 반나절 | 같은 경보: 마지막 전체 리허설 100일 초과 **(S2)** |
| 고객 전 한 번 | S8 직후 | §4.2 첫 전체 리허설 | 하루 | — |

## 2. 호스트 패치

호스트 자동 업데이트는 꺼져 있다(#441). 정책은 `NoAutoUpdate=1`이고 `wuauserv`·`UsoSvc`는 사용 안 함이다. 받는 방식은 (나) Windows 예약
설치로 정했다(추천안 채택, 사장님 2026-12-11). 적용은 #699에서 하고, 명령은 첫 회에 실측해 이 절에 적는다. 첫 달에 예약 시각을
어기면 (가)로 바꾼다.

공개 저장소라 기록 표에는 KB 번호를 적지 않고 비공개 장부에 적는다.

| 방식 | 하는 일 | 사람 |
|---|---|---|
| (가) 사람이 받는 창 | 매월 둘째 화요일 뒤 첫 일요일 04:40 KST(2027: 01-17·02-14·03-14·04-18·05-16·06-13·07-18·08-15·09-19·10-17·11-14·12-19) | 그 시각에 깨어 있어야 함 |
| (나) Windows 예약 설치 | `NoAutoUpdate` 삭제, `AUOptions=4`, `ScheduledInstallDay=1`(일), `ScheduledInstallTime=4`, `NoAutoRebootWithLoggedOnUsers` 삭제(남겨 두면 로그인된 사용자가 있을 때 재시작하지 않는다), `wuauserv`·`UsoSvc`를 다시 켠다. 첫 달은 재시작 기록(이벤트 1074)으로 예약 시각을 지켰는지 확인한다 | 다음 날 아침 확인만 |

**두 방식 공통**

1. 백신 정의는 매일 받는다(Windows Update 서비스 없이 되는 경로로, 예: `Update-MpSignature -UpdateSource MMPC` 예약 작업). 호스트 백신 상태는 S0에서 비공개 장부에 점검해 둔다.
2. 창 전후 15분 안에 백업 회차(매시 :05~:35)가 돌면 그 회차가 빈다. 다음 회차를 기다리면 되고, 손대지 않는다.
3. 창 뒤 10분 안에 다음을 확인한다.
   - [`incident-runbook.md`](incident-runbook.md) §2.1의 3번 "복구 뒤 확인"
   - [`collection-runbook.md`](collection-runbook.md) §4.4의 semaphore 교착 확인. 끊긴 수집 회차는 `eatbid-lock-release`가 10분마다 풀지만, 풀렸는지는 본다.
4. CNPG 전환 뒤에는 base backup 시각(S10에서 정함)과 창이 겹치지 않게 한다.
5. (가) 방식의 원격 업데이트는 GUI 없이 한다. 예: `UsoClient StartInteractiveScan` 또는 PSWindowsUpdate의 `Install-WindowsUpdate -AcceptAll -AutoReboot`. 첫 회에 어느 것이 이 PC에서 도는지 확인해 적는다.
6. 서비스를 다시 끌 때 Windows 11의 WaaSMedicSvc가 되켤 수 있다. 다음 패치 전에 `Get-Service wuauserv,UsoSvc`로 상태를 본다.

**기록**

| 날짜 | 방식 | 받은 KB | 끊김(분) | 이상 | 실행 / 확인 |
|---|---|---|---|---|---|
| 2026-12-09 | 자동(사고) | (비공개 장부) | 6 | 백업 한 회차 실패 | Windows Update / — |

## 3. 상황별 갈래

모든 갈래의 첫 단계는 [`incident-runbook.md`](incident-runbook.md) §1(첫 10분)이다. 고치기 전에 원인인지 잰다.

### 3.1 호스트가 재시작·정전 뒤 다시 켜졌다

1. 재시작 주체를 가른다. 호스트 PowerShell에서 다음을 실행한다.
   ```powershell
   Get-WinEvent -FilterHashtable @{LogName='System';Id=1074,41,6008} -MaxEvents 10 | Select TimeCreated,Id,ProviderName,Message | Format-List
   ```
   - `1074`와 `MoUsoCoreWorker`가 보이면 Windows Update다.
   - `41`(Kernel-Power)이나 `6008`(예기치 않은 종료)이 보이면 정전이나 강제 종료다.
2. 정전이었다면 VM은 정상 종료 신호를 받지 못했다. postgres 첫 로그에서 crash recovery를 확인한다.
   ```powershell
   kubectl --context eatbid-prod -n eatbid logs deploy/postgres --tail=50
   ```
   - `database system was interrupted` 다음에 `redo done`이 나오면 정상 복구다.
   - `PANIC`이나 `invalid page`가 나오면 §3.4(DB 손상)로 간다.
3. 끊긴 백업 회차가 R2 `backup/postgres/incoming/`에 잘린 객체를 남겼을 수 있다. 감시는 `hourly/`만 보고, 다음 회차가 6시간 지난 것을 지우므로 손대지 않는다.
4. 나머지는 [`incident-runbook.md`](incident-runbook.md) §2.1의 3·4번대로 한다.
5. 호스트가 아예 켜지지 않는다면 BIOS의 "전원 복귀 시 자동 켜짐" 설정을 의심한다. 이 설정의 현재 값은 S0 장부에 적는다. 현장의 누군가가 전원을 눌러야 한다.

### 3.2 호스트는 켜졌는데 VM이 안 켜졌다

호스트 관리자 PowerShell에서 실행한다.

```powershell
Get-VM eatbid-k3s | Select Name,State,Status
Get-WinEvent -LogName 'Microsoft-Windows-Hyper-V-Worker-Admin','Microsoft-Windows-Hyper-V-VMMS-Admin' -MaxEvents 20 | Select TimeCreated,Id,Message
Start-VM eatbid-k3s
```

| 보이는 것 | 원인 | 조치 |
|---|---|---|
| `0x800705AA` 또는 메모리 부족 | 호스트 여유 메모리 < 24GB | 호스트의 다른 프로그램을 끈다([`k3s-hyperv-vm.md`](k3s-hyperv-vm.md) §2.1) |
| VM은 Running인데 바깥으로 안 나감 | 호스트 NAT `eatbid-vm-nat`가 사라짐 | `Get-NetNat`로 본다. 없으면 `New-NetNat -Name eatbid-vm-nat -InternalIPInterfaceAddressPrefix 172.30.0.0/24`. `New-EatbidVm.ps1`을 다시 돌리면 VM이 이미 있어 멈춘다 |
| Paused-Critical | 호스트 C: 가득 참 | 호스트 C:에 자리를 만든 뒤 `Resume-VM`을 실행한다 |

### 3.3 `pgdata` PVC가 지워졌다

**순서가 생명이다. postgres를 내리는 것은 PV가 `Retain`인 것을 확인한 뒤에만 한다.** 파드가 붙어 있는 동안에는 `pvc-protection`이
실제 삭제를 막지만, 파드가 사라지는 순간 PVC 삭제가 끝나고 `Delete` PV는 디렉터리째 지워진다. 2026-12-10에는 아직 `Delete`였다(§6, S3).

1. **PV를 바로 `Retain`으로 바꾼다**(§6의 명령). PVC가 `Terminating`이어도 PV 패치는 된다. 결과를 `kubectl get pv`로 확인한다.
2. 수동 백업을 한 번 제출하고 R2에 성공 표식이 생기는지 본다. 그동안 postgres 파드를 재시작하지 않는다.
3. Argo CD 자동 sync를 끊는다. 끊지 않으면 Argo가 새 빈 PVC를 만들고, 그 위에서 migration이 빈 스키마를 만든다. 그러면 사이트는
   200인데 `app`이 비는, 가장 나쁜 모양이 된다. Retain을 확인했으면 그다음에 postgres를 0으로 내린다.
4. PV는 `Released`로 남는다. PV의 `spec.claimRef`를 지우고, 새 PVC에 `spec.volumeName`으로 그 PV를 묶는다.
   이미 지워졌다면 R2 백업에서 복원한다(§3.4의 제자리 복원).
5. 복원한 뒤 `app` 표마다 행 수를 직전 덤프와 대조하고, 그다음 자동 sync를 다시 켠다.

### 3.4 DB가 손상됐거나 잘못된 쓰기가 났다

운영 DB에 제자리로 복원한다. [`backup-and-restore.md`](backup-and-restore.md) §4.2는 새 클러스터를 세우는 절차라 그대로 쓰지 않는다.

1. 쓰기를 멈춘다. server·web을 0으로 내리고, 수집 CronWorkflow를 suspend한다. Argo 자동 sync는 끊는다. sync가 suspend를 되돌리기 때문이다.
2. 사고 직전 덤프를 고른다. CNPG 뒤에는 PITR 목표 시각을 고른다. 덤프는 VM에 scp로 옮긴다. `kubectl exec -i`·`kubectl cp`는 1MB가 넘으면 조용히 손상된다.
3. 잘못된 쓰기가 `app`에만 있으면 `pg_restore --schema=app --clean --if-exists --no-owner --no-privileges`로 좁힌다.
4. `app` 표마다 행 수를 덤프와 대조한다. 그다음 sync를 다시 켜서 provisioning이 권한을 세우게 하고, server·web과 수집을 되돌린다.
5. 덤프 시각 뒤에 생긴 `app` 쓰기는 사라진다. 그 구간을 사건 기록과 고객 공지에 적는다.

### 3.5 R2 버킷에 닿지 않는다 / Cloudflare 계정이 정지됐다

둘은 다르다. **계정 정지면 같은 계정의 DNS와 터널도 멈추므로 사이트도 안 열린다.** 그때는 이 표가 아니라 §3.6처럼 다른 공개
경로(다른 DNS 공급자, 다른 터널·공개 IP)를 새로 세워야 하며, 4시간을 약속하지 않는다. 아래 표는 버킷만 장애이거나 지워진 경우다.

| 영향 | 동작 | 조치 |
|---|---|---|
| 수집 | raw 저장이 실패하면 발행하지 않는다(원칙상 맞다) | 예약은 그대로 둔다. 실패 회차는 R2가 돌아온 뒤 `daily-reconcile`과 백필이 채운다 |
| 백업 | 매시 회차가 실패한다 | **지금은 `app`의 R2 밖 사본이 없다(S4, 아직 없음).** 그 전이면 즉시 로컬에 `pg_dump --schema=app`을 떠서 운영 PC 밖에 둔다 |
| Argo 로그 보관 | 같은 버킷을 쓴다. 감시 workflow가 실패로 보일 수 있다 | 경보를 R2 원인으로 묶어서 읽는다 |
| 사이트·값 조회 | 버킷만 장애면 로컬 DB로 계속 돈다 | 고객 영향은 새 공고가 갱신되지 않는 것이다 |

Cloudflare 지원 연락 경로와 계정 소유자는 S0 장부에 적는다.

### 3.6 호스트를 잃었다(디스크 고장·도난·화재)

§4.2와 같은 길을 cold standby(AWS, 추천안 채택 사장님 2026-12-11, #710)에 **운영 overlay로** 간다. 가장 흔한 "상실"은 회선 장애라서, 옛 호스트가 나중에
다시 살아날 수 있다. 그러면 트래픽이 두 DB로 갈리고, 두 클러스터가 함께 수집하고, 같은 `hourly/`에 백업을 쓴다. 그래서 세우기 전에 먼저 옛 쪽을 막는다.

0. **옛 호스트를 막는다.** Cloudflare에서 터널 자격을 새로 만들고(옛 자격 폐기), 운영 R2 토큰과 운영 Infisical identity를 회전한다.
   옛 VM에 닿을 수 있으면 끈다. 새 자격으로 새 클러스터를 세운다.
1. cloudflared를 띄운다. 부트스트랩은 자동 sync 없이 적용하므로 [`k3s-hyperv-vm.md`](k3s-hyperv-vm.md) §5대로
   `prod.application.yaml`을 다시 적용한다. 옛 커넥터가 남아 있지 않은지 Cloudflare 대시보드에서 본다.
2. 4시간 안에 다 세울 수 없을 것 같으면, `app`만 먼저 복원하고 server·web을 띄운다. `core`는 그 뒤에 복원하거나 재처리한다.
   어느 쪽으로 갈지는 1시간째에 판단한다.
3. 수집은 다시 켠 뒤 놓친 기간을 `daily-reconcile`과 백필이 채운다([`collection-runbook.md`](collection-runbook.md)). 고객 공지는
   문자 단체 발송으로 한다(추천안 채택, 사장님 2026-12-11, 준비는 #705). 무엇이 사라졌는지(RPO 구간의 `app` 쓰기)를 사실대로 적는다.

## 4. 복구 리허설

### 4.1 데이터 리허설 (달마다)

명령은 [`backup-and-restore.md`](backup-and-restore.md) §4.1(`tools/ops/restore-drill.sh`)이 소유한다. 이 문서가 더하는 것은 넷이다.

1. **최신 하나 + 무작위 daily 하나를 복원한다.** 최신만 복원하면 오래된 daily가 깨져 있어도 모른다. 지금 스크립트는 `hourly/` 경로만
   받는다. daily 인자는 **(S2, 아직 없음)**이다. CNPG 뒤에는 보존 30일 안에서 PITR 목표 시각을 무작위로 고른다.
2. **`app`을 표마다 대조한다.** 표마다 `count(*)`와 가장 최근 시각을 운영의 같은 시각 값과 비교한다.
3. **기록을 두 군데에 남긴다.** 사람이 읽는 것은 `backup-and-restore.md` §4.3 표에 적는다. 경보가 읽는 것은 R2의 리허설 기록 한 줄이다.
   R2 토큰은 버킷 단위라 접두사로 좁힐 수 없다. 그래서 그 한 줄은 기록 전용 작은 버킷이나 다른 공급자에 쓰고, 개발 PC에 운영 버킷 쓰기 토큰을 두지 않는다 **(S2)**.
4. **분기에 한 번은 두 번째 위치에서 `app`을 복원한다** **(S4 뒤)**. 한 번도 복원해 보지 않은 사본은 사본이 아니다.

스크립트는 R2 자격을 운영 클러스터의 `eatbid-r2` Secret에서 읽는다. 클러스터가 없을 때 Infisical에서 받는 방식은 **(S2)**다.

### 4.2 전체 리허설 (분기마다, 고객 전에 한 번)

운영과 분리된 cold standby에서 **저장소 + 리허설 전용 Infisical 환경 + R2 읽기 전용 토큰만으로** 서비스를 처음부터 세운다. "집 PC가 사라졌다"를 가정한다.
운영 호스트에는 두 번째 VM을 띄우지 않는다. 남은 메모리가 4.3GB뿐이다. **운영 자격을 리허설 클러스터에 하나도 넣지 않는다.** 지금
`Bootstrap-EatbidCluster.ps1`은 overlay와 무관하게 운영 identity로 `infra/base/secrets.yaml`(R2 읽기·쓰기, 텔레그램)을 적용하고, 운영 버킷에
쓰는 OpenObserve·Argo artifactRepository와 운영 Application을 띄운다. 그래서 S8의 리허설 경로 없이는 전체 리허설을 하지 않는다.

| 단계 | 하는 일 | 근거 | 잴 것 |
|---|---|---|---|
| 1 | 클라우드 VM 하나(8 vCPU·32GB·디스크 200GB)에 k3s를 같은 버전으로 설치한다 | cloud-init **(S8, 아직 없음)**. Hyper-V 경로는 [`k3s-hyperv-vm.md`](k3s-hyperv-vm.md) §2 | 분 |
| 2 | `Bootstrap-EatbidCluster.ps1 -RepoRoot <저장소> -TargetContext <새 context> -Drill` | `-Drill`은 리허설 Infisical identity를 쓰고, cloudflared-creds·운영 secrets·운영 Application·관측 앱을 건너뛴다 **(S8)**. 기본 `TargetContext`가 `eatbid-vm`이라 반드시 준다. pwsh 7 필요 | 분. **Secret이 하나라도 빠지면 그것이 첫 결과다** |
| 2.5 | 리허설 Infisical 환경에 `runtime/postgres` 값이 있는지 보고, 덤프와 같은 이름의 역할 셋을 만든다 | [`backup-and-restore.md`](backup-and-restore.md) §4.2의 2단계, [`k3s-hyperv-vm.md`](k3s-hyperv-vm.md) §3 | 분 |
| 3 | 리허설 Application으로 sync한다. postgres가 Ready이고 migration이 빈 스키마를 만든다 | 리허설 overlay **(S8)**: cloudflared·OpenObserve·artifactRepository 없음, CronWorkflow 전부 suspend | 분 |
| 4 | 덤프를 R2에서 받아 VM에 scp한 뒤 파일 입력으로 복원한다(`pg_restore --clean --if-exists --no-owner --no-privileges`) | `kubectl exec -i`·`kubectl cp`는 1MB가 넘으면 이 k3s에서 조용히 손상된다([`k3s-hyperv-vm.md`](k3s-hyperv-vm.md) §4). 파일 입력 스크립트 **(S8)** | 분 |
| 5 | provisioning → server·web Ready | [`backup-and-restore.md`](backup-and-restore.md) §4.2 | 분 |
| 6 | 확인: port-forward로 공개 상태 확인 operation이 200인지 **(S1)**, `app` 표 행 수가 덤프와 같은지 본다 | 로그인은 쓰지 않는다. Google OAuth 콜백이 운영 주소로 간다 | 성공/실패 |
| 7 | VM을 지운다. Cloudflare 대시보드에서 운영 터널 커넥터가 하나인지 본다 | — | — |

- 리허설에서 재는 값은 1~5단계의 합이다. 실제 RTO는 여기에 감지(바깥 감시), 계정 로그인, 옛 호스트 차단(§3.6 0단계), 터널 전환을 더한 "감지부터 공개 응답까지"다. 리허설 값에 이 넷의 추정을 더한 값이 4시간을 넘으면 ADR 0103 결정 7(a)에 해당하므로 issue로 올린다.
- 끝난 뒤 인수 조건을 확인한다. 리허설 동안 운영 버킷에 새 객체가 0개여야 하고, 운영 터널 커넥터는 1개여야 한다.
- **운영 Application으로 sync하지 않는다.** 그러면 다음 일이 생긴다.
  - 운영 터널에 커넥터가 붙는다.
  - 리허설 백업이 운영 `backup/postgres/hourly/`에 올라가 백업 신선도 감시를 속인다.
  - 운영 heartbeat가 가려진다.
  - 수집이 eaT와 R2 raw에 쓴다.
  - 리허설 클러스터의 InfisicalSecret이 운영 쓰기 자격을 받는다.
- 이 PC의 Hyper-V로 연습하더라도 운영 VM과 같은 스위치·NAT·IP를 쓰지 않는다(`New-EatbidVm.ps1`의 `-VmName`·`-SwitchName`·`-NatName`·`-SubnetPrefix`·`-VmIp`·`-WorkDir`).

## 5. 용량 점검 (달마다)

| 자리 | 명령(읽기) | 경고 | critical |
|---|---|---|---|
| 노드 디스크 | `kubectl --context eatbid-prod -n eatbid exec deploy/postgres -- df -h /` (Git Bash는 `MSYS_NO_PATHCONV=1`, CNPG 뒤에는 primary 파드 이름으로) | 75% | 85% (퇴거는 95%) |
| 호스트 C: | 호스트 PowerShell `Get-PSDrive C` | 여유 60GB | 여유 30GB |
| VHDX 파일 | `Get-VHD C:\VMs\eatbid\eatbid-k3s.vhdx` → FileSize / Size | — | — (호스트 C:가 대신 잡는다) |
| 노드 메모리 | `kubectl --context eatbid-prod top nodes` | 85% | 92% |
| DB 크기 | `select pg_size_pretty(pg_database_size(current_database()))` | 지난달 대비 +20% | — |
| R2 백업 크기 | `rclone size r2:eatbid-lake/backup/postgres`(자격은 §0) | 지난달 대비 +30% | — |
| 같은 노드 남의 작업 | `kubectl --context eatbid-prod top pods -A --sort-by=memory`에서 eatbid 밖 namespace | 합 2GB | — |

2026-12-10 기준값은 다음과 같다. R2 백업 크기는 재지 않았다.

| 자리 | 값 |
|---|---|
| 노드 디스크 | 53%(153/290GB) |
| 호스트 C: 여유 | 160GB |
| VHDX | 221/300GB |
| 노드 메모리 | 67%(16.2/24GB) |
| DB | 67GB |

## 6. 사람이 하는 운영 쓰기 (이 문서가 실행하지 않는다)

실행자와 확인자를 나눈다. 확인자가 실행 전에 명령을 읽고, 실행 뒤에 결과를 본다.

| 무엇 | 명령 | 언제 | 되돌리기 |
|---|---|---|---|
| `pgdata` PV를 Retain으로 | `kubectl --context eatbid-prod patch pv <PV 이름> -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'` | S3, 지금 | 같은 명령에 `Delete` |
| 바깥 감시 URL 교체 | Infisical의 `HEARTBEAT_URL` 값 교체 → 다음 기대 검사 회차부터 | S1 | 옛 값으로 |
| R2 bucket lock | Cloudflare 대시보드 → R2 → `eatbid-lake` → 잠금 규칙: `raw/` 무기한, `backup/postgres/daily/` 28일 | S4 | 관리자 토큰으로만 바꿀 수 있다 |
| 호스트 업데이트 방식 | §2 | S7 | 정책 키·서비스 상태를 되돌린다 |

PV 이름은 `kubectl --context eatbid-prod get pvc -n eatbid pgdata -o jsonpath='{.spec.volumeName}'`로 얻는다.
2026-12-10에는 `pvc-fea3877c-…`였다.

## 7. 바깥 감시가 살아 있는지 (달마다)

- 패치 재시작(끊김 약 6분)은 heartbeat 경보를 울리지 않는다. 주기 15분에 유예 10분이기 때문이다. 대신 그 재시작에서 **부팅 알림**이
  텔레그램과 이메일로 왔는지 본다.
- heartbeat 경로 자체는 달마다 한 번 일부러 시험한다. Healthchecks.io에서 check 하나의 주기를 잠깐 줄여 경보가 두 경로로 오는지
  보고 되돌린다. 안 오면 경보 경로가 깨진 것이니 그것을 먼저 고친다.
