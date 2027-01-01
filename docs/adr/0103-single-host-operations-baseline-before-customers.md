# 0103 — 고객 전 운영 최소선: 단일 호스트를 유지하고, 복구를 증명하고, 바깥에서 지켜본다

- Status: Proposed
- Date: 2026-12-10
- Supersedes: [ADR 0012](0012-security-observability-and-recovery-baseline.md)의 일부. 0012의 "raw와 DB backup을 독립 위치에
  두고 restore drill을 한다"는 원칙을 **완화한다**. 독립 위치에는 `app`과 재구축용 Secret 사본만 두고(결정 4), raw는 같은 Cloudflare
  계정에 남긴다. 그래서 Cloudflare 계정 자체를 잃으면 `core`를 원본에서 다시 만드는 길도 eaT 재수집뿐이다(결정 2 표). 지금은 raw와 DB 백업이 같은 R2
  계정·같은 버킷에 있다.
  [`runtime-and-deployment.md`](../architecture/runtime-and-deployment.md) §9의 "RPO 1시간, RTO 4시간"과 "R2 raw: versioning"은
  결정 2·4로 바꾼다. [ADR 0085](0085-postgres-on-cloudnativepg.md)(Proposed)의 결정 2(주 1회 base backup)는 매일로 고치기를 제안한다(결정 4).
- 관련 작업: #1619(`app` 5분 사본), #566(이 설계), #374·PR #411(CNPG 전환), #489(두 번째 백업 위치), #441(호스트 업데이트 끔), #536(감시 정리)
- 계획서: [`2026-12-10-ops-resilience-before-customers.md`](../superpowers/plans/2026-12-10-ops-resilience-before-customers.md)
- 런북 초안: [`host-maintenance-and-recovery-drills.md`](../operations/host-maintenance-and-recovery-drills.md)

## Context

운영은 집 PC 한 대(Windows 11 Pro, RAM 32GB) 위의 Hyper-V VM 하나(12 vCPU·24GB·VHDX 최대 300GB)에서 도는 단일 노드 k3s다.
2026-12-10에 읽기 전용으로 잰 값은 아래와 같다.

| 항목 | 값 | 판단 |
|---|---|---|
| 노드 디스크 | 290GB 중 153GB 사용(53%) | 퇴거 기준은 `nodefs.available<5%`(cloud-init `eviction-hard`)라 약 123GB 남았다. CNPG 이전에 필요한 90GB는 있다 |
| 호스트 C: | 465GB 중 305GB 사용, 160GB 여유. VHDX 파일 221GB(최대 300GB) | VHDX가 최대까지 크면 호스트 여유가 약 81GB로 준다 |
| 노드 메모리 | 24GB 중 16.2GB(67%). postgres 10.7GB, limit 없음 | 여유 약 8GB |
| 호스트 메모리 | 여유 4.3GB | 운영 호스트에 두 번째 VM을 띄울 자리가 없다 |
| DB | 67GB. `core` 38GB · `ingest` 24GB · `mart` 5GB · **`app` 2MB** | 원본에서 다시 만들 수 없는 것은 `app`뿐이다 |
| 같은 클러스터의 남의 것 | 다른 운영 저장소(이하 ops-platform)가 **같은 Argo CD**로 `observability`의 두 번째 cloudflared 터널·Healthchecks.io heartbeat(5분)·백업·Secret·Grafana 대시보드를 배포한다. 그 AppProject의 destination에 `argocd` namespace가 있어, 저장소의 `infra/platform/grafana.application.yaml`이 만든 `argocd/grafana` Application을 이미 대신 소유하고 있다. 그 밖에 `mutbyeol-staging`(다른 제품), `arc-runners`(onnuri GitHub 러너 2종, docker 포함) | 디스크·메모리만이 아니라 배포 권한(Argo CD)도 나눠 쓴다. 우리 재구축 길(`deploy/prod`+Infisical)에 그 스택은 없다 |
| PV | `pgdata` 포함 다섯 모두 `local-path`, reclaimPolicy `Delete` | PVC를 지우는 순간 DB 디렉터리가 함께 지워진다 |
| k3s | v1.35.5, datastore sqlite, API 인증서 만료 2027-10-09 | 시작할 때 만료 120일 안이면 갱신한다(2027-06-11부터) |
| 백업 | 매시 `pg_dump` → R2 한 계정·한 버킷(`eatbid-lake`). raw도 같은 버킷 | 12-09 재시작으로 한 회차 실패. R2에는 S3 버전 보관·Object Lock이 없고 접두사별 bucket lock만 있다 |
| 복원 리허설 | 2026-09-16 한 번뿐. 문서는 "달마다"라고 적었지만 10·11월은 없었다. 새 클러스터 세우기(전체 RTO)는 0번 | 복구 가능하다는 증거가 석 달 묵었다 |
| 호스트 재시작 | Windows Update 자동 재시작 기록(이벤트 1074): 10-14·11-11·12-04·12-09. 12-09 뒤 자동 업데이트를 껐다(#441) | 재시작은 멈췄지만 보안 패치가 안 들어간다. 호스트 보안 구성의 세부는 공개 저장소에 적지 않고 비공개 장부에 둔다(결정 3) |
| 호스트 부팅 | BIOS 전원 복귀 설정은 모른다 | 정전 뒤 저절로 켜지는지 모른다 |
| 바깥 감시 | Better Stack HTTP 모니터(`/today` 3분)+heartbeat, ops-platform의 Healthchecks.io check(Uptime Kuma 응답만 봄). 두 곳 모두 경보 수신자를 모른다(#536). `https://eatbid.net/`는 307(`/login`)을 준다 | 호스트가 꺼지면 누가 알게 되는지 확실하지 않다 |
| 계정 | 도메인 등록처·만료, Cloudflare·GitHub·Infisical·Tailscale의 2단계 인증·복구 코드가 [`accounts-and-secrets.md`](../operations/accounts-and-secrets.md)에서 "확인 필요" | Cloudflare 한 계정이 DNS·터널·R2(raw·백업)를 다 쥔다 |

고객이 생기면 바뀌는 것은 둘이다. 첫째, 장애가 "우리 불편"에서 "고객이 마감 전에 값을 못 받음"이 된다. 성수기 하루가 1년을
가른다. 둘째, `app`에 고객 사업장·이용권·투찰 기록이 쌓이고, 잃으면 되돌릴 수 없다. 반대로 규모는 작다. 고객은 수십 곳이고
동시 사용자는 한 자리 수다. 몇 분 끊겨도 eaT 투찰 자체는 막히지 않는다.

검토한 방안은 다음과 같다(요금은 환율·부가세에 따라 움직인다).

| 방안 | 월 비용(추정) | 장애를 줄이나 | 판정 |
|---|---|---|---|
| **A. 단일 호스트 유지 + 계정 정리·복구 증명·바깥 감시·패치·이웃 분리** | 전기 1.5~3.3만 원 + R2 수천 원~2만 원대 + 감시 0원 | 끊김 시간은 그대로다. **모르고 지나가는 장애, 잃는 데이터, 다시 못 세우는 상황**을 없앤다 | **채택** |
| **G. A + 클라우드 cold standby(평소 0원, 리허설·재해 때만 VM을 빌림)** | 평소 0원, 리허설 1회에 수천 원 | 호스트를 잃었을 때 갈 곳이 정해진다 | **A와 함께 채택**(결정 5) |
| B. 지금 클라우드 VM으로 상시 이전(Lightsail 8 vCPU·32GB) | 약 23만 원($164) | 정전·회선·재시작은 줄지만 단일 VM이라 HA가 아니다 | 지금은 기각. 결정 7의 조건이 오면 다시 연다 |
| C. 국내 클라우드(네이버클라우드 8 vCPU·32GB) | 약 35만~38만 원, 디스크 별도 | B와 같다 | 기각 |
| D. Hetzner 전용 vCPU(CCX33) | €138.49(2026-06 인상 뒤) | B와 같다, 국외 지연 | 기각 |
| E. 노드 둘(집 PC + 클라우드) CNPG `instances: 2` | 23만 원 이상 | 끊김을 줄인다 | 기각. ADR 0085 결정 4도 두 번째 노드를 허용하지만, 수십 곳 규모에 비해 비용과 운영 복잡도(노드 간 네트워크·장애 조치 시험)가 크다 |
| F. 현행 그대로 | 0원 | 바뀌는 게 없다 | 기각. 리허설 공백, 감시 수신자 불명, 계정 단일점이 그대로 남는다 |

요금 근거: [Lightsail 번들](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-bundles.html),
[ncloud 서버 요금](https://www.ncloud.com/charge/region/jp), [Hetzner CCX33](https://spendark.com/instances/ccx33/).
전기는 상시 100~150W(월 72~108kWh)에 주택용 누진 2~3구간 단가(kWh당 214.6~307.3원)를 곱한 추정이다. 실측 전력은 없다.

## Decision

1. **고객 첫 계약부터 결정 7의 조건이 올 때까지 단일 호스트 VM에서 운영한다.** HA가 아니라는 것을 숨기지 않는다.
   대신 2~10으로 "끊기면 곧 알고, `app`은 잃지 않고, 다른 곳에 다시 세울 수 있음을 증명한" 상태를 만든다.

2. **복구 목표를 상황별로 나눠 적고, 리허설로 잰 값만 고객에게 말한다.**

   | 상황 | `app` RPO | 서비스 RTO | 근거 |
   |---|---|---|---|
   | 호스트 재시작(패치·정전 뒤 복귀) | 0 | 10분 | 12-09 실측 6분 |
   | 잘못된 쓰기·DB 손상 | 5분(결정 4의 `app` 사본) | 4시간 | 매시 덤프 + 5분 `app` 사본 → WAL 연속 보관(`archive_timeout` 5분) |
   | 호스트 상실 | 위와 같음 | 4시간(cold standby에서) | 결정 5의 분기 리허설로 처음 잰다 |
   | R2 버킷만 장애·삭제 | 24시간(두 번째 위치 일 1회) | 서비스는 계속, 수집·백업만 멈춤 | 결정 4 |
   | Cloudflare 계정 정지 | 24시간 | DNS·터널도 멈춘다. 다른 DNS·공개 경로를 새로 세워야 하므로 4시간을 약속하지 않는다. `core`는 eaT 재수집으로만 | 결정 3·4 |

   리허설로 재기 전의 RTO는 "목표"로만 쓴다. 고객 약관·안내문에 "보장"이나 가용률 수치를 쓰지 않는다.

3. **계정과 접근 경로를 먼저 장부에 채운다(고객 전 필수).** 저장소는 공개이므로 장부를 둘로 나눈다.
   - 공개 장부 [`accounts-and-secrets.md`](../operations/accounts-and-secrets.md)에는 계정마다 소유자(역할), 2단계 인증 여부, 복구 수단이
     **어디에 있는지**만 적는다.
   - 값과 약점(호스트·VM 주소·계정·키, 호스트 보안 구성, 도메인 만료일, 복구 코드)은 비공개 장부(Infisical의 운영자 전용 폴더와
     오프라인 봉인 문서)에 둔다. 복구 코드와 결정 4 암호화 사본을 푸는 열쇠는 Infisical 밖, 오프라인 봉인 문서에만 둔다. Infisical을
     잃었을 때도 열 수 있어야 하기 때문이다.
   - 도메인 자동 갱신과 Tailscale 기기 키 만료 끄기를 확인한다. 봉인 문서는 사장님 외에 열 사람으로 가족 한 명을 정한다(추천안 채택, 사장님 2026-12-11. 지정은 사장님 할 일 #663).
   - 수동 Secret과 Infisical `prod` 값은 암호화한 사본을 결정 4의 두 번째 위치에 함께 둔다. Infisical에 접근하지 못하면 다시 세울 수
     없기 때문이다.

4. **백업은 서로 다른 두 공급자에 두고, R2는 접두사별 잠금으로 지킨다.**
   - R2에는 지금처럼 전체를 둔다(CNPG 뒤에는 WAL + base backup). ADR 0085 결정 2의 base backup은 주 1회가 아니라 **매일**로 한다.
     주 1회면 최악에 7일치 WAL(약 300GiB)을 다시 재생해야 해서 RTO 4시간이 위험하다.
   - 두 번째 위치에는 하루 한 번 `app` 논리 덤프(ADR 0085 결정 3, 2MB)와 결정 3의 암호화 사본을 둔다. R2와 **다른 공급자·다른 자격증명**이며
     삭제 잠금(Object Lock 등)을 켠다. CNPG 전에도 지금 덤프에서 `--schema=app`만 따로 떠 보낸다.
   - `app`은 전체 백업과 따로 **5분마다** R2에 복사한다(`eatbid-db-app-copy`, #1619). 원본이 없는 기록이라 CNPG 전환 전에도
     잃는 구간을 줄인다. 사본 하나에는 `app` 덤프와, `app`이 가리키는 `core`·`ingest` 내부 ID의 외부 식별자 대응표를 같은
     snapshot에서 담는다. 전체 백업보다 나중의 사본을 덮을 때 내부 ID가 아니라 외부 식별자로 같은 대상인지 확인하기 위해서다.
     보존은 전체 백업과 같아 5분 간격은 2일, 하루 하나는 30일이다. 30일 동안 5분 간격을 모두 두면 객체가 8,640개가 되고,
     보존을 더 길게 잡으면 개인정보가 전체 백업보다 오래 남는다. 2일이면 576개, 하루 하나가 30개다.
   - R2는 S3 버전 보관을 지원하지 않는다([R2 S3 호환표](https://developers.cloudflare.com/r2/api/s3/api/)). 대신 bucket lock을 접두사별로 건다.
     `raw/`는 무기한(원칙 1의 불변 raw와 같은 뜻), `backup/postgres/daily/`는 28일(30일 정리 작업과 부딪히지 않게)로 하고,
     `hourly/`·`incoming/`은 백업 회차가 지우고 옮겨야 하므로 잠그지 않는다. CNPG 전환 뒤 경로(`backup/postgres-cnpg/`)는 barman 보존
     정리와 부딪히지 않는 잠금 기간을 전환 때 함께 정한다. 잠금 규칙은 관리자 토큰으로 바뀔 수 있다는 한계가 있고, 그래서 그 토큰은
     결정 3의 비공개 장부에서 따로 관리한다.
   - `app`을 다른 공급자(국외 포함)에 두고 삭제 잠금을 거는 것은 개인정보 처리방침의 위탁·국외 이전 목록과 파기 시점에 닿는다.
     두 번째 위치를 켜기 전에 처리방침에 공급자와 백업 보존 기간을 적는다. 리허설용 클라우드 VM도 같다.

5. **복원 리허설을 일정과 경보로 묶고, 장소를 미리 정한다.**
   - 달마다(매월 첫 주) 데이터 리허설, 분기마다(1·4·7·10월) 전체 리허설을 한다. 결과는 [`backup-and-restore.md`](../operations/backup-and-restore.md)
     §4.3 표와, 경보가 읽는 기록 한 줄에 남긴다. 데이터 리허설이 35일, 전체 리허설이 100일 넘게 없으면 기대 검사가 경보를 낸다.
     문서에 "달마다"라고만 적어 두면 9월 이후처럼 조용히 멈춘다.
   - 전체 리허설은 **운영 호스트가 아닌 일회용 클라우드 VM**(cold standby, 방안 G)에서 한다. 운영 호스트에는 두 번째 VM을 띄울 메모리가
     없고, 실제 호스트 상실이면 그 PC는 없다. 같은 길이 재해 때의 복구 경로다.
   - 리허설 클러스터는 **운영 자격을 하나도 받지 않는다.** 지금 `Bootstrap-EatbidCluster.ps1`은 overlay와 무관하게 운영 Infisical
     identity로 `infra/base/secrets.yaml`을 적용하고(R2 읽기·쓰기, 텔레그램), 운영 버킷에 쓰는 OpenObserve·Argo artifactRepository와
     운영 Application을 띄운다. 그래서 리허설 전용 Infisical 환경(R2 읽기 전용 토큰, 알림 값 없음), 리허설 전용 secrets·Application,
     cloudflared·관측 앱 제외, 모든 CronWorkflow `suspend`를 갖춘 리허설 경로를 따로 만든다. 인수 조건은 "리허설 동안 운영 버킷에
     새 객체 0개, 운영 터널 커넥터 1개"다.
   - 첫 전체 리허설은 CNPG를 기다리지 않고 **고객 전에 지금 덤프 방식으로** 한다. CNPG 뒤에는 `bootstrap.recovery`로 다시 잰다
     (복구용 Cluster에는 `backup` 절을 넣지 않는다).

6. **호스트가 죽어도 울리는 바깥 감시를 하나로 모은다.**
   - 서버에 **공개 상태 확인 operation 하나**를 둔다(`packages/contracts`가 소유, 인증 없음, DB를 한 번 읽음, `Cache-Control: no-store`).
     기대 검사 회차(15분)가 그 주소를 **공개 도메인으로** 부른다. redirect를 따르지 않고, 응답이 정확히 200이고 `cf-cache-status`가 HIT가
     아닐 때만 Healthchecks.io에 ping하고, 아니면 `/fail`을 친다. 호스트·VM·k3s·터널·server·DB 중 무엇이 죽어도 ping이 끊긴다.
     `/`나 `/login`은 server·DB가 죽어도 200(또는 307)을 내므로 쓰지 않는다. 인증 없는 operation이 매번 DB를 읽으면 부하 공격의
     표적이 되므로, 결과를 서버 안에서 수 초 동안 기억하고 속도 제한을 건다.
   - 이 ping은 Argo 기대 검사에 묶여 있다. 컨트롤러가 멈추거나 CNPG 전환처럼 CronWorkflow를 일부러 멈출 때는 거짓 경보가 난다.
     그래서 Argo와 무관하게 **바깥에서 당겨 오는 HTTP 감시 하나**(같은 operation, 5분)를 남긴다. 전환 밤처럼 일부러 멈출 때는 두
     check를 일시정지하고, 다시 켜는 것을 런북 체크리스트에 넣는다.
   - 백업 회차가 성공 표식을 확인한 뒤 ping한다. 조용히 실패하는 백업(GitLab 2017 유형)을 막는다.
   - 호스트·VM 부팅을 알린다(#441).
   - 경보 경로는 둘이다. 텔레그램 운영 방과 이메일이다. Healthchecks.io 무료(check 20개, 텔레그램 기본 연동, BSD-3이라 자체 호스팅으로도 옮길 수 있음)로 한다.
     ops-platform의 기존 check·계정이 이미 있으므로 **먼저 그 소유자와 수신자를 확인**하고, 같은 계정을 쓸지 정한다. Better Stack
     heartbeat는 옮긴 뒤 정리하고, HTTP 모니터는 위 바깥 HTTP 감시로 바꿔 남긴다. 클러스터 안 Uptime Kuma는 바깥 감시로 세지 않는다.

7. **클라우드 상시 이전은 날짜가 아니라 조건으로 연다.** 아래 하나라도 생기면 방안 B를 다시 계산한다.
   (a) 성수기(3월 새 학기) 전 마지막 전체 리허설이 RTO 4시간을 넘음, (b) 성수기 평일 08~18시에 호스트 원인 장애가 한 분기에 두 번,
   (c) 가정용 회선 약관 문제를 통신사가 실제로 제기, (d) 유료 고객 월 매출이 클라우드 비용의 10배를 넘음, (e) 호스트 PC를 개인 용도로
   다시 써야 함. (a)는 피해가 나기 전에 판단하는 조건이다.

8. **호스트 보안 패치는 달마다 받는다.** 지금은 사장님 지시로 자동 업데이트를 꺼 두었다(#441). 받는 방식은 (나)로
   정했다(추천안 채택, 사장님 2026-12-11). 실행은 #699에서 한다. (가) 매월 둘째 화요일 뒤 첫 일요일 04:40 KST에 사람이 받는 창. (나) Windows 예약 설치
   (`AUOptions=4`, 일요일 04시). (나)는 계획서가 기각한 "활성 시간" 방식과 달리 시각을 정하는 정책이지만, Windows 11이 지키는지는
   첫 달에 재시작 기록으로 확인하고, 어기면 (가)로 간다. 어느 쪽이든 백신 정의는 매일 받는다(Windows Update 서비스 없이 되는 경로로). 창 시각은 CNPG base backup과 겹치지 않게
   한다. 창 직후 [`collection-runbook.md`](../operations/collection-runbook.md) §4.4대로 남은 자물쇠를 확인한다. 끊긴 수집 회차는
   `eatbid-lock-release`가 10분마다 푼다. 재시작은 k3s 인증서 갱신 조건도 채운다.

9. **운영 클러스터에서 eatbid 밖 작업의 자리를 정한다(고객 전, 추천안 채택 사장님 2026-12-11).** 배포 권한과 자원을 나눠 쓰는 것이 문제다.
   - onnuri 러너와 mutbyeol staging은 다른 호스트로 옮기는 것이 기본이다. 못 옮기면 `ephemeral-storage`·memory limit과
     ResourceQuota를 걸고, `PriorityClass`로 postgres·server·web보다 먼저 쫓겨나게 한다. 2026-10-01~07의 퇴거 사고는 우리 백업이
     원인이었지만, docker로 이미지를 빌드하는 러너는 같은 방식(노드 디스크를 한 번에 채움)으로 같은 일을 낼 수 있다.
   - ops-platform의 배포 권한을 좁힌다. 그 AppProject의 destination에서 `argocd` namespace를 빼고, eatbid Application을 전용
     AppProject로 옮기며, `argocd/grafana`의 소유를 저장소 정의로 되돌릴지 그쪽으로 넘길지 정한다. 두 Infisical operator의 감시
     범위가 겹치지 않는지 본다. eatbid 재구축(결정 5)은 그 스택 없이 되어야 한다.

10. **용량 경계와 PV 보존.** 노드 디스크 75%에서 경고, 85%에서 critical이다(퇴거 95%보다 앞). 호스트 C: 여유 60GB에서 경고, 30GB에서
    critical이다. 노드 메모리는 85%에서 경고, 92%에서 critical이다. postgres는 ADR 0085 결정 5대로 limit을 두지 않는다. `pgdata` PV의
    reclaimPolicy는 `Retain`으로 바꾼다(사람이 실행, 런북 §6). Retain이어도 PVC가 지워지면 Argo가 새 빈 PVC를 만들어 빈 DB가 뜰 수
    있으므로, 그 갈래의 대응 절차를 런북에 둔다.

## Consequences

- 고객에게 말할 수 있는 문장이 생긴다. "고객 데이터는 매일 서로 다른 두 곳에 백업하고, 달마다 실제로 복원해 본다. 서버가 멈추면
  운영자가 바깥 감시로 알림을 받는다." 알림까지 걸린 시간은 리허설·실제 사건에서 잰 뒤에만 숫자로 말한다. 가용률 수치는 약속하지 않는다.
- 사람이 하는 정기 일이 는다. 월 1회 패치(창 방식이면 약 30분), 월 1회 데이터 리허설(약 1시간), 분기 1회 전체 리허설(반나절)이다.
  리허설이 빠지면 경보가 울리므로 빠졌다는 사실은 숨지 않는다.
- 끊김 시간 자체는 줄지 않는다. 정전·회선·하드웨어 고장이면 cold standby에 세우는 동안(목표 4시간) 서비스가 멈춘다. cold standby는 AWS로 정했다(추천안 채택, 사장님 2026-12-11, #710).
- 다른 제품(mutbyeol·onnuri·ops-platform)의 운영이 바뀐다. 사장님이 추천안대로 정했다(2026-12-11): 러너·staging은 다른 PC로 옮기고, ops-platform 권한은 좁힌다. 실행은 #694·#714에서 한다.
- 새로 생기는 비용은 R2 WAL 보관(압축 없이 30일이면 약 1.3TB, 월 약 $20, 매일 base backup을 더하면 약 $25. barman 압축을 켜면 그보다
  작다. 압축률은 리허설에서 잰다), 두 번째 공급자(사실상 0원), 리허설 때 클라우드 VM 몇 시간(수천 원)이다.
- k3s 상태(sqlite)는 백업하지 않는다. 클러스터는 GitOps(`deploy/prod`)와 결정 3의 Secret 사본으로 다시 만든다. 분기 전체 리허설이
  그 사본이 최신인지 확인한다.
