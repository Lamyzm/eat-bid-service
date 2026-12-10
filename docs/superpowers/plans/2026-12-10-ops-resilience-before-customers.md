---
id: PLAN-OPS-RESILIENCE-BEFORE-CUSTOMERS-2026-12-10
status: plan
canonical_for: none
last_reviewed: 2026-12-10
review_trigger: first-paying-customer-host-move-or-adr-0103-decision
---

# 고객 전 운영 안정성 — 점검 결과와 해야 할 순서 (2026-12-10, #566)

결정의 권위는 [ADR 0103](../../adr/0103-single-host-operations-baseline-before-customers.md)(Proposed)이 갖는다. 이 문서는
그 결정을 낳은 점검과, 구현 issue로 쪼갠 **순서**만 적는다. 반복 절차는
[`host-maintenance-and-recovery-drills.md`](../../operations/host-maintenance-and-recovery-drills.md)(런북 초안)가 소유한다.

## 0. 한 줄 결론

집 PC 한 대 운영은 고객 수십 곳까지 그대로 간다. 다만 고객 전에 네 가지를 바꾼다.

1. **계정과 접근 경로를 장부에 채운다.** Cloudflare 한 계정이 DNS·터널·raw·백업을 다 쥐는데, 2단계 인증과 복구 코드가 "확인 필요"다.
2. **복구되는지 다시 증명한다.** 마지막 증거가 9월 16일이다.
3. **호스트가 죽으면 밖에서 30분 안에 알린다.** 지금은 감시가 두 곳인데 둘 다 수신자를 모른다.
4. **고객 상태 2MB를 다른 공급자에도 둔다.** 지금은 R2 한 계정뿐이다.

상시 클라우드 이전은 월 23만 원 이상이 들고, 그래도 HA가 아니다. 대신 평소 0원인 클라우드 cold standby를 리허설 장소로 정한다.
상시 이전은 조건으로 연다(ADR 0103 결정 7).

## 1. 가치 — 왜 지금인가

- 고객이 생기면 장애의 무게가 바뀐다. 사장님이 불편한 일에서 **고객이 마감 전에 값을 못 받는 일**이 된다.
  성수기 하루가 1년을 가르는 도구다(90일 중 31일에 공고가 몰린다).
- 잃으면 되돌릴 수 없는 것은 `app` 하나다(이용권·사업장·투찰 기록). 지금은 2MB지만 고객마다 는다.
- 지금 넷이 막혀 있다. 계정 장부 공백, 리허설 석 달 공백, 감시 수신자 불명, R2 단일 공급자.

## 2. 점검 결과 (2026-12-10, 모두 읽기 전용)

### 2.1 백업과 복구

| 본 것 | 결과 | 출처 |
|---|---|---|
| 백업 방식 | 매시 `pg_dump` → R2 `backup/postgres/`(hourly 2일·daily 30일), 회차 약 30분 | [`backup-and-restore.md`](../../operations/backup-and-restore.md) |
| 최근 회차 | 12-09 17:05 KST 회차 실패(exit 143, 호스트 재시작), 그 뒤 정상 | `kubectl get wf -l …cron-workflow=eatbid-db-backup` |
| 복원 리허설 | 2026-09-16 한 번(데이터만, 16분). 10·11월 없음. 새 클러스터 세우기는 0번 | 같은 문서 §4.3 |
| CNPG 전환 | PR #411 열림(매니페스트·도구·전환 runbook, 운영 무변경). ADR 0085 Proposed | #374 인계 노트 |
| 백업-마이그레이션 충돌 | 12-09에도 재현(덤프의 ACCESS SHARE 잠금이 ALTER를 막음). ADR 0091이 재시도로 완화 | 12-09 사건 노트 |
| 두 번째 위치 | 없음. raw와 백업이 R2 한 계정·한 버킷(`eatbid-lake`). ADR 0012의 "독립 위치"를 지금 어기고 있다 | #489 |
| R2 삭제 보호 | R2는 S3 버전 보관·Object Lock을 지원하지 않는다. 접두사별 bucket lock만 있다. `runtime-and-deployment.md` §9의 "R2 raw: versioning"은 사실과 다르다 | [R2 S3 호환표](https://developers.cloudflare.com/r2/api/s3/api/) |
| 스키마 크기 | `core` 38GB · `ingest` 24GB · `mart` 5GB · `app` 2MB · `monitoring` 2MB | `pg_total_relation_size` |

겹치는 교훈이 있다. GitLab 2017 사고 때 백업이 다섯 가지 있었지만 하나도 쓸 수 없었다. pg_dump 버전이 맞지 않아 조용히
실패했고, 실패 메일은 반송됐다. 근본 원인은 "복원을 시험하는 책임자가 없었다"였다
([요약](https://dev.to/gabrielanhaia/gitlab-had-5-backup-methods-and-none-worked-reliably-restore-test-yours-nightly-2hhb)).
우리 §4.3 표가 9월 뒤로 빈 것도 같은 모양이다. 그래서 ADR 0103 결정 5는 리허설을 **경보가 지키는 일정**으로 만든다.

### 2.2 호스트 재시작과 부팅

- 이벤트 1074(재시작 주체)는 10-14·11-11·12-04·12-09에 남아 있다. 12-09 사건 노트와 #441은 11-10·12-04·12-09로 적었는데,
  호스트 로컬 시각으로는 11-11 04:14다. 10-14 기록(TrustedInstaller)은 이번에 처음 봤고, 그날의 끊김 기록은 없다.
- 12-09 뒤 사장님 지시로 자동 업데이트를 껐다(#441). 정책은 `NoAutoUpdate=1`·`AUOptions=1`·`NoAutoRebootWithLoggedOnUsers=1`이다.
  호스트 보안 구성의 세부(패치 수준, 백신 상태 등)는 이 저장소가 공개라 적지 않는다. 점검 결과는 비공개 장부로 옮긴다(S0).
- 남은 위험은 패치와 정의 업데이트가 이제 들어오지 않는다는 것이다. 호스트는 Tailscale로만 열려 있고, 공개 트래픽은 VM 안의
  cloudflared가 받는다. 그래서 급하지는 않지만, 몇 달 미루면 위험이 쌓인다. Microsoft는 자동 재시작 금지 정책 대신 마감 방식을 권한다
  ([update policies](https://learn.microsoft.com/en-us/windows/deployment/update/update-policies)).
- VM 설정은 `AutomaticStartAction=Start`, `AutomaticStopAction=ShutDown`이다. 12-09에 정상 종료한 뒤 사람 없이 복구됐다(6분, 실측).
- **BIOS의 "전원 복귀 시 자동 켜짐" 설정은 확인하지 못했다.** 이 설정이 꺼져 있으면
  정전 뒤 누군가 전원을 누를 때까지 RTO가 끝없이 늘어난다.

### 2.3 디스크·메모리

| 자리 | 지금 | 한계 | 남은 폭 |
|---|---|---|---|
| 노드 디스크(VHDX 안) | 153 / 290GB | kubelet 퇴거 `nodefs.available<5%`(cloud-init `eviction-hard`) ≈ 276GB | 약 123GB |
| 호스트 C: | 305 / 465GB, VHDX 파일 221GB(최대 300GB) | VHDX가 다 크면 +79GB | 약 81GB |
| 노드 메모리 | 16.2 / 24GB(postgres 10.7GB) | OOM | 약 8GB |
| 호스트 메모리 | 여유 4.3GB | VM 24GB 고정 | 두 번째 VM 자리 없음 |

- CNPG 전환 밤에는 옛 DB와 새 DB가 함께 있어야 하므로 여유 90GB가 필요하다(#374 노트). 지금 상태로는 가능하다.
- 전환 뒤 WAL이 R2로 못 올라가면 노드에 쌓인다. 시간당 1.8GiB, 하루 44GiB이므로 업로드가 이틀 막히면 여유 대부분을 먹는다.
  그래서 "WAL 보관 실패"는 critical 경보여야 한다.
- 같은 클러스터에 eatbid 밖 작업이 있다.
  - `mutbyeol-staging`: 다른 제품
  - `arc-runners`: onnuri GitHub 러너 2종, docker 포함
  - 다른 운영 저장소(ops-platform)가 **같은 Argo CD로** 배포하는 `observability` 스택: 두 번째 cloudflared 터널,
    백업·heartbeat·Secret, Grafana·VictoriaMetrics·Uptime Kuma. 그 AppProject는 `argocd` namespace에도 쓸 수 있어, 이미
    `argocd/grafana` Application을 대신 소유하고 있다
- PV 다섯 모두 `local-path`·`Delete`다.

### 2.4 클러스터 자체

- k3s는 v1.35.5이고 datastore는 sqlite다. sqlite에서는 `k3s etcd-snapshot`이 동작하지 않는다
  ([k3s 문서](https://github.com/k3s-io/docs/blob/main/docs/cli/etcd-snapshot.md)). 우리는 클러스터 상태를 백업하지 않는다.
  대신 GitOps와 Infisical 수동 Secret 사본으로 다시 세우는데, 이 길을 처음부터 걸어 본 적이 없다.
- API 인증서는 2027-10-09에 만료된다. k3s는 시작할 때 만료 120일 안이면 인증서를 갱신하므로, 2027-06-11부터 재시작하면 갱신된다
  ([k3s advanced](https://docs.k3s.io/advanced)).

### 2.5 바깥 감시

- 지금 바깥 감시는 둘이다.
  - **Better Stack**: HTTP 모니터 1개(`/today` 3분)와 heartbeat 1개. heartbeat는 기대 검사 회차 끝마다 ping하며 `HEARTBEAT_URL`을 쓴다.
  - **ops-platform의 Healthchecks.io check**(`observability/hub-heartbeat`, 5분): Uptime Kuma가 응답하는지만 본다.
- **어느 쪽이든 경보를 받는 계정과 경로를 아무도 모른다**(#536 6번).
- 공개 주소 `https://eatbid.net/`는 307(`/login?next=%2F`)을 준다. `/login`은 web만 살아 있으면 200이라 server·DB가 죽어도 통과한다.
  지금 응답은 `cf-cache-status: DYNAMIC`이므로 캐시로 200이 나오지는 않지만, 나중에 캐시 규칙을 켜면 그렇게 될 수 있다.
  공개 상태 확인 operation은 아직 없다(`/api/health/ready`는 404).
- 9월의 Oracle Always Free 상태 페이지 계획([2026-09-19](2026-09-19-status-page-on-oracle-free.md))은 만들지 않았다.
  이 계획은 그것보다 먼저 할 일을 앞에 둔다.

| 서비스 | 무료 한도 | 텔레그램 | 비고 |
|---|---|---|---|
| Healthchecks.io | check 20개 | 무료에서 됨 | `/start`·`/fail` 신호, BSD-3 자체 호스팅 가능 ([pricing](https://healthchecks.io/pricing), [telegram](https://healthchecks.io/integrations/telegram)) |
| Better Stack | 모니터 10·heartbeat 10 | 없음(Slack·이메일) | 지금 쓰는 것, 수신자 불명 ([pricing](https://betterstack.com/pricing)) |
| UptimeRobot | 모니터 50, 5분 | 유료부터 | heartbeat도 유료 |

### 2.6 계정과 접근

[`accounts-and-secrets.md`](../../operations/accounts-and-secrets.md) §1 표에서 다음 항목이 "확인 필요"로 남아 있다.

- 도메인 등록처와 만료일
- Cloudflare·GitHub·Infisical·Tailscale의 2단계 인증과 복구 코드
- 운영 호스트 Windows 계정

호스트 Tailscale 주소와 ssh 계정은 문서에 없고 개인 메모에만 있다. 처음 맡은 사람은 호스트에 닿을 수 없다. 도메인 만료나
Cloudflare 계정 잠금은 호스트 고장보다 흔하고, 복구에는 더 오래 걸린다.

### 2.7 비용 (월, 추정 포함)

| 항목 | 지금 | 이 계획 뒤 | 근거 |
|---|---|---|---|
| 호스트 전기 | 1.5~3.3만 원(추정) | 같음 | 상시 100~150W, 주택용 2~3구간 단가. 실측 전력 없음 |
| R2 백업 | 매시 덤프. 크기 미측정 | CNPG 뒤 WAL 30일 약 1.3TB(약 $20) + 매일 base 약 $5, 압축 전 기준 | #374 실측 WAL 시간당 1.8GiB, R2 $0.015/GB-월. 압축률은 리허설에서 잰다 |
| 두 번째 위치(`app` 2MB/일 + Secret 사본) | 0 | 사실상 0 | Backblaze B2 등은 첫 10GB 무료 |
| 바깥 감시 | 0 | 0(Healthchecks.io 무료) | |
| cold standby 리허설 | 0 | 분기에 몇 시간, 수천 원 | 시간 단위 과금 VM |
| 상시 클라우드 이전 시 | — | Lightsail 8 vCPU·32GB 약 23만 원, ncloud 35만~38만 원 | ADR 0103 방안 B·C |

집 PC 운영의 숨은 비용은 돈이 아니라 위험이다. 정전, 가정용 회선, 호스트를 개인 용도로 쓰는 일이 그렇다.
KT 인터넷 이용약관(2025-06)에는 무승인 서버 설치와 사업 목적 이용을 금지하는 조항이 있다
([약관 PDF](https://corp.kt.com/attach/board/BS00000005/70/(%EC%9D%B4%EC%9A%A9%EC%95%BD%EA%B4%80+%EC%A0%84%EB%AC%B8)+%EC%9D%B8%ED%84%B0%EB%84%B7%EC%84%9C%EB%B9%84%EC%8A%A4+%EC%9D%B4%EC%9A%A9%EC%95%BD%EA%B4%80_202506.pdf)).
Cloudflare Tunnel은 바깥에서 들어오는 포트를 열지 않지만, 사업 목적 조항은 그대로 남는다. 어느 통신사 회선인지는 확인하지 못했다.

## 3. 사용자 흐름 — 장애가 났을 때 누가 무엇을 아는가

**지금**

1. 호스트가 꺼진다. 클러스터 안 경보도 함께 꺼진다.
2. 바깥 감시 두 곳이 누군가에게 알린다. 그게 누군지는 모른다.
3. 사장님은 사이트가 안 열리거나 kubectl이 끊겨서야 안다. 12-09가 그랬다.

**이 계획 뒤**

1. 호스트·터널·server·DB 중 하나가 죽는다.
2. 15분 안에 기대 검사가 공개 상태 확인을 통과하지 못해 ping이 끊기거나 `/fail`이 간다.
3. 10분 유예 뒤 Healthchecks.io가 텔레그램과 이메일로 알린다. 최악은 25분이다.
4. 호스트 재시작이면 부팅 알림이 함께 와서 원인이 바로 갈린다.
5. 운영자는 런북 §3의 상황별 갈래로 간다. 정전, VM 안 켜짐, PVC 삭제, R2 정지, 호스트 상실이 각각 따로 있다.
6. 호스트를 잃었으면 cold standby에 세운다. 분기 리허설로 걸어 본 길이다.
7. 고객 공지는 사장님이 정한 경로로 한다.

## 4. 기각한 대안과 이유

| 대안 | 기각 이유 |
|---|---|
| 지금 클라우드로 상시 이전 | 월 23만 원 이상이고 단일 VM이라 HA도 아니다. 조건으로 연다(ADR 0103 결정 7) |
| 노드 둘 HA(CNPG `instances: 2`) | ADR 0085도 허용하는 길이다. 하지만 비용과 운영 복잡도가 수십 곳 규모에 과하다 |
| 운영 호스트에 리허설 VM을 띄움 | 남은 메모리가 4.3GB라 운영 VM을 굶긴다. 실제 호스트 상실이면 그 PC가 없다 |
| 리허설을 운영 overlay로 sync | 운영 터널에 커넥터가 붙는다. 운영 백업 폴더에 덤프가 올라가 백업 신선도 감시를 속인다. 운영 heartbeat를 가린다. 수집이 eaT와 R2에 쓴다 |
| 자동 업데이트를 다시 켜고 활성 시간만 설정 | 재시작 넷이 모두 SYSTEM 자동 재시작이었다. Windows 11은 정책 하나로 막히지 않는다는 보고가 있다([Q&A](https://learn.microsoft.com/en-us/answers/questions/5916635/windows-11-25h2-forces-automatic-reboot-during-act)) |
| 자동 업데이트를 영구히 끄고 패치를 안 함 | 보안 위험이 쌓인다 |
| raw 전체를 두 번째 공급자에 복사 | raw는 수백 GB이고 계속 늘어 비용과 egress가 든다. bucket lock으로 삭제를 막고, 잃으면 eaT에서 다시 받는다(5년 백필 실적) |
| R2 `backup/` 전체에 잠금 | 매시 회차가 hourly를 지우고 `incoming/`→`hourly/`로 옮기는 동작이 막힌다 |
| 하트비트를 `/`나 `/login`으로 | `/`는 307이고, `/login`은 server·DB가 죽어도 200이다 |
| 클러스터 안 Uptime Kuma로 바깥 감시 | 호스트와 함께 죽는다 |
| Better Stack 유지 | 텔레그램이 없고 수신자도 모른다. 옮기는 데 드는 것은 `HEARTBEAT_URL` 값과 코드 두 줄이다(#536) |
| Oracle Always Free(ARM 24GB)를 상시 대피처로 | 비용은 0이지만 우리 이미지가 amd64라 multi-arch 빌드가 먼저다. 무료 자원은 회수될 수 있다. cold standby 후보로만 남긴다(결정 5는 AWS) |
| 오래된 상태 페이지 계획 먼저 | 상태 페이지는 "고객에게 알리기"다. "우리가 먼저 안다"가 앞선다. 고객이 생긴 뒤 S11 |

## 5. 명세 — 구현 issue로 쪼갤 단위와 순서

새 기능 멈춤(2026-12-10) 중이므로 이 표는 **멈춤이 풀린 뒤**, 또는 운영 작업으로 허용된 범위에서 연다. 운영 쓰기가 드는 단계는
모두 사람이 실행하고, 실행자와 확인자를 나눈다(§6).

| 순서 | 단위 | 내용 | 기존 issue | 운영 쓰기 | 크기 |
|---|---|---|---|---|---|
| S0 | 계정·접근 장부 | `accounts-and-secrets.md`의 "확인 필요"를 채운다: 도메인 만료·자동 갱신, 2단계 인증, 복구 코드 오프라인 보관, Tailscale 키 만료 끄기, 호스트·VM 접속 정보 위치. 공개 장부에는 위치만, 값과 호스트 보안 구성은 비공개 장부에(ADR 0103 결정 3). BIOS 전원 복귀 설정, 호스트 백신 상태 점검. break-glass 봉인 문서와 암호화 사본 열쇠의 오프라인 보관 | 새 issue | 계정 설정(사람) | 작음 |
| S1 | 바깥 감시 | ① 기존 Healthchecks.io check(ops-platform)의 계정·수신자를 확인한다. ② 공개 상태 확인 operation(contracts 소유, 인증 없음, DB 한 번 읽기, `no-store`)을 만든다. ③ 기대 검사가 공개 도메인으로 그 operation을 불러 redirect 없이 정확히 200이고 `cf-cache-status`≠HIT일 때만 ping하고, 아니면 `/fail`. ④ 백업 성공 ping. ⑤ 텔레그램+이메일. ⑥ Argo와 무관한 바깥 HTTP 감시 하나(같은 operation, 5분)를 남기고 Better Stack heartbeat 정리. operation은 결과를 수 초 기억하고 속도 제한 | #536 6번에 붙임 | Secret 값 교체(사람) | 중간 |
| S2 | 데이터 리허설 재개 + 경보 | 12월 데이터 리허설을 지금 방식으로 한 번 하고 §4.3에 적는다. 함께 할 것: `restore-drill.sh`에 daily 경로 인자 추가, 자격을 클러스터 Secret 대신 Infisical에서 받는 방식 추가, 경보가 읽는 리허설 기록 자리(R2 토큰은 버킷 단위라 접두사 제한이 없으므로, 기록 전용 작은 버킷이나 다른 공급자에), "35일·100일 초과" 기대 검사 | 새 issue | 기록 버킷 쓰기 | 작음 |
| S3 | `pgdata` Retain + PVC 삭제 갈래 | `kubectl patch pv … Retain`. 런북 §3.3 갈래를 확정 | #374 | **있음(사람)** | 아주 작음 |
| S4 | 두 번째 위치(임시안) | 선행: 개인정보 처리방침에 공급자·국외 이전·백업 보존 기간을 적는다. 그 뒤 매일 `pg_dump --schema=app`과 암호화 Secret 사본을 다른 공급자(삭제 잠금)로 보낸다. R2 `raw/`·`backup/postgres/daily/` bucket lock | #489 | 새 자격증명·잠금 규칙(사람) | 작음 |
| S5 | 이웃 작업 자리 | onnuri 러너와 mutbyeol staging은 다른 호스트로(못 옮기면 limit·quota·PriorityClass). ops-platform은 AppProject로 `eatbid` namespace 쓰기를 막는다 | #694·#714(결정 1·8) | 있음 | 중간 |
| S6 | 용량 경보 | 노드 디스크 75/85%, 호스트 C: 60/30GB, 노드 메모리 85/92%. 호스트 값은 VM 밖이라 부팅 알림과 같은 호스트 작업이 보낸다 | #441 + 새 issue | 호스트 예약 작업(사람) | 작음 |
| S7 | 패치 방식 적용 + 첫 회 | 결정 2에 따라 (나)로 간다. `NoAutoUpdate` 삭제, `AUOptions=4`·`ScheduledInstallDay=1`·`ScheduledInstallTime=4`, `NoAutoRebootWithLoggedOnUsers` 삭제, 서비스 둘을 다시 켬. 예약 시각을 어기면 (가)로 바꾸고 비GUI 업데이트 명령을 정함. 백신 정의는 매일. 첫 회는 2027-01-17 | #699(#441) | 호스트(사람) | 작음 |
| S8 | 리허설 경로 + cold standby | 리허설 전용 Infisical 환경(R2 읽기 전용 토큰, 알림 값 없음)과 리허설 전용 secrets·Application·overlay(cloudflared·OpenObserve·artifactRepository 없음, CronWorkflow 전부 suspend). Bootstrap에 `-Drill`(운영 identity·cloudflared-creds·운영 Application을 쓰지 않음). 인수 조건: 리허설 동안 운영 버킷 새 객체 0개, 운영 터널 커넥터 1개. 선행: 처리방침에 리허설 VM 공급자. 클라우드 VM용 cloud-init. 덤프 파일 입력 복원 스크립트(`kubectl exec -i` 1MB 손상을 피해 scp). 확인은 로그인 대신 상태 확인 operation과 `app` 행 수 대조 | 새 issue | 없음(운영과 분리) | 중간 |
| S9 | 첫 전체 리허설(고객 전) | S8로 cold standby에 지금 덤프 방식으로 세운다. RTO를 실측하고 Secret 사본이 최신인지 확인한다 | 새 issue | 없음 | 중간 |
| S10 | CNPG 전환 | PR #411 병합 → 사전 준비 → 전환 밤. 반영할 것: base backup 매일(ADR 0103 결정 4), 패치 창과 겹치지 않는 시각, WAL 보관 실패 critical. 그 뒤 리허설은 `bootstrap.recovery`로 | #374, PR #411 | **있음(사람, 밤 창)** | 큼 |
| S11 | 고객 공지·상태 페이지 | 장애 공지 경로, Oracle 상태 페이지 계획 재검토 | 2026-09-19 계획 | 없음 | 중간 |

**왜 이 순서인가**

- S0을 맨 앞에 둔다. 계정 잠금이나 도메인 만료는 다른 모든 복구 경로를 막는다. 그리고 S1·S4·S9가 S0의 장부를 쓴다.
- S1~S3은 작고, 각각 "모르고 지나감", "복구 증거 없음", "한 줄 실수로 DB 상실"을 막는다.
- S4는 CNPG를 기다리지 않는다. `app`이 2MB라 지금 덤프에서 따로 뜨는 데 몇 초면 된다. 이게 없으면 "두 곳에 백업" 문장을 쓸 수 없다.
- S5·S6은 S10(CNPG) 전에 끝낸다. 전환 밤에 디스크 90GB가 필요하고 WAL이 쌓일 수 있다.
- S8·S9를 S10 앞에 둔다. CNPG가 밀려도 재구축 증거가 함께 밀리지 않게 하려는 것이다. S10 뒤 첫 분기에 `bootstrap.recovery`로 다시 잰다.

**첫 유료 고객 전에 반드시 끝낼 것**: S0·S1·S2·S3·S4. 1인 운영이고 새 기능 멈춤 중이라 아홉을 한꺼번에 약속하지 않는다. 다섯은 모두 작고,
"모르고 지나감·복구 증거 없음·DB 한 줄 실수·`app` 단일 위치·계정 잠금"을 막는다. S6·S7·S8·S9·S5는 성수기(3월) 전, S10은 그 뒤 첫 밤 창이 목표다.

## 6. 역할 분리 (설계·구현·리뷰)

- 설계자와 리뷰어는 서로 다른 에이전트다. 이 계획서·런북·ADR은 #566 세션이 썼다.
- 검토는 손대지 않은 서브에이전트 둘이 했다. 하나는 반증 리뷰, 하나는 장애 상황 실사용 리뷰다. 둘 다 결론 없이 산출물만 받고
  "왜 틀렸는지 찾아라"로 맡았다.
- 고친 판은 앞의 두 리뷰어가 아닌 새 리뷰어가 다시 본다.
- S0~S11을 구현할 때도 구현 세션과 리뷰 세션을 나눈다. 운영 쓰기(S0·S3·S4·S5·S7·S10)는 실행자와 확인자를 나눈다.
  확인자가 실행 전에 명령을 읽고, 실행 뒤에 결과를 본다. 1인 운영에서 확인자는 별도 Claude 세션이 맡고, 실행은 사람이 한다.

## 7. 사장님 결정 (추천안 채택, 사장님 2026-12-11)

처음 판에서는 아래 여덟 가지를 사장님 확인으로 남겼다. 사장님이 2026-12-11에 "지금 답하지 않은 것은 추천대로"라고 정했다.
그래서 일곱은 추천안을 결정으로 적었고, 사실을 묻는 한 가지(6)는 확인할 사실로 남겼다. 이 문서는 결정까지만 적는다. 운영 설정이나
권한을 바꾸는 실행은 결정마다 연 별도 issue에서 한다.

| 번호 | 정할 것 | 결정 |
|---|---|---|
| 1 | 운영 PC에서 도는 다른 제품(onnuri GitHub 러너, mutbyeol staging) | **다른 PC로 옮긴다.** 추천안 채택(사장님 2026-12-11). 러너가 이미지를 빌드하다 디스크를 채우면 eatbid DB가 쫓겨난다. 옮길 곳이 없으면 한도(limit·quota·PriorityClass)를 거는 차선책으로 간다. 실행은 #694 |
| 2 | 호스트 보안 패치 받는 방식 | **(나) Windows 예약 설치, 매주 일요일 04시.** 추천안 채택(사장님 2026-12-11). 1인 운영에서 새벽 창은 빠지기 쉽다. 재시작 시각이 정해지면 12-09 같은 평일 낮 재시작이 없다. 첫 달에 재시작 기록으로 예약 시각을 지키는지 확인하고, 어기면 (가) 사람이 받는 창으로 간다. 백신 정의는 매일 받는다. 실행은 #699(지금 꺼 둔 상태는 #441) |
| 3 | 장애를 고객에게 알리는 경로 | **문자 단체 발송.** 추천안 채택(사장님 2026-12-11). 고객이 수십 곳이고 사장님들이 가장 확실히 보는 경로다. 상태 페이지는 고객이 생긴 뒤 S11에서 본다. 준비는 #705 |
| 4 | 정전 대비(BIOS 전원 복귀, UPS) | **BIOS "전원 복귀 시 자동 켜짐"을 지금 켠다(0원). UPS는 정전 기록이 한 번이라도 생기면 산다.** 추천안 채택(사장님 2026-12-11). 둘 다 사장님 손이 필요하다(#662) |
| 5 | 호스트를 잃었을 때 세울 곳(cold standby) | **AWS.** 추천안 채택(사장님 2026-12-11). 평소에는 0원이고 리허설 때 몇 시간만 빌린다. 9월 환경 계획에 이미 AWS 층이 있고, 우리 이미지가 amd64라 바로 뜬다. 리허설 경로와 첫 전체 리허설은 #710 |
| 7 | 비상 봉인 문서를 열 사람 | **가족 한 명을 정한다.** 추천안 채택(사장님 2026-12-11). 열쇠와 복구 코드가 사장님 한 사람에게만 있으면, 그 사람이 연락되지 않는 날이 곧 복구할 수 없는 날이다. 누구로 할지는 사장님이 정한다(#663) |
| 8 | ops-platform의 eatbid 운영 Argo CD 권한 | **좁힌다.** 추천안 채택(사장님 2026-12-11). ops-platform은 지금 `argocd` namespace까지 쓸 수 있고 eatbid의 grafana Application을 대신 소유한다. 그쪽 앱은 `observability` namespace에만 둔다. 문서 결정까지만이고 AppProject 변경은 #714에서 한다 |

### 확인할 사실

| 번호 | 사실 | 쓰는 곳 |
|---|---|---|
| 6 | 운영 PC 인터넷이 어느 통신사의 가정용 회선인가(#666) | 비공개 장부(S0). 사업자 회선으로 바꾸는 것은 ADR 0103 결정 7(c)의 조건이 올 때로 미룬다 |

### 사장님 할 일

결정은 위에 적었다. 아래는 사장님 손이 있어야 끝나는 일이다.

- [ ] 운영 PC BIOS에서 "전원 복귀 시 자동 켜짐"을 켠다. 켠 값을 비공개 장부(S0)에 적는다. (결정 4, #662)
- [ ] 정전 기록(이벤트 41·6008)이 한 번이라도 생기면 UPS(10만~20만 원대)를 산다. (결정 4, #662)
- [ ] 비상 봉인 문서를 열 가족 한 명을 정하고, 봉인 문서가 어디 있는지 알려 둔다. (결정 7, S0, #663)
- [ ] 운영 PC 인터넷의 통신사와 회선 종류를 비공개 장부에 적는다. (확인할 사실 6, #666)

## 8. 하지 않는 것

- 가용률 수치(99.9% 등)를 고객에게 약속하지 않는다. 리허설로 잰 RTO만 "목표"로 말한다.
- 이 계획을 위해 운영 클러스터·DB·호스트에서 바꾼 것은 없다. 측정은 모두 `kubectl get/top/exec psql(select)`과 호스트·VM ssh 읽기로 했다.
- 상태 페이지·HA·상시 클라우드 이전은 이 계획의 범위가 아니다. 조건이 오면 연다.
