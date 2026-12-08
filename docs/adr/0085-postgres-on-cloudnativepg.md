# 0085 — 운영 PostgreSQL을 CloudNativePG 한 인스턴스로 옮기고 백업을 WAL 연속 보관으로 바꾼다

- Status: Proposed
- Date: 2026-12-08
- Supersedes: 없음. [ADR 0012](0012-security-observability-and-recovery-baseline.md)의 "raw와 DB backup을 독립 위치에
  두고 restore drill을 한다"는 유지하고, 그 수단(매시 `pg_dump`)만 바꾼다. 승인되면 `runtime-and-deployment.md` §10의
  "측정 후 도입: CloudNativePG 또는 managed PostgreSQL" 항목을 이 ADR이 닫는다.
- 관련: [ADR 0084](0084-small-transactions-and-database-owned-locks.md) 결정 3·단계 1이 "매시 pg_dump를 WAL 연속 백업으로
  바꾼다"를 정했고 그 방식을 이 ADR에 맡긴다.
- 관련 작업: #350, 이전 계획 [`2026-12-08-postgres-cnpg-migration.md`](../superpowers/plans/2026-12-08-postgres-cnpg-migration.md)

## Context

운영 PostgreSQL은 `infra/base/app.yaml`의 Deployment 하나다(`postgres:16-alpine`, `replicas: 1`, `Recreate`, memory
limit 없음, `shared_buffers=2GB`). 데이터는 k3s 기본 `local-path` PVC `pgdata`에 있다. 노드는 32GB 호스트 위 VM 하나
(12 vCPU·24GB·300GB)다. 백업은 CronWorkflow `eatbid-db-backup`이 매시 5분에 `pg_dump --format=custom`을 떠서 파이프로
R2 `backup/postgres/`에 바로 올린다(hourly 2일, daily 30일). 아래는 2026-12-08 `kubectl get`으로 본 값이다.

| 항목 | 값 |
|---|---|
| postgres 파드 메모리 | 11,076Mi. 노드 전체 사용 16,602Mi / 24,030Mi(69%) |
| 재시작 | 4회. 마지막은 2026-12-04 13:18 UTC, `exitCode 255, reason Unknown` |
| 백업 회차 시간 | 11:05:00 → 11:34:55 UTC(약 30분) |
| PVC | `pgdata`, `local-path`, 요청 2Gi(local-path는 크기를 강제하지 않는다), **reclaimPolicy `Delete`** |
| DB 크기 | 67GB(ADR 0084 실측). 이전 직전에 다시 잰다(계획 §1) |

손으로 메우는 문제는 다섯이다. 원인이 하나는 아니다.

1. **백업이 마이그레이션과 부딪힌다.** `pg_dump`는 30분 동안 모든 표에 ACCESS SHARE 잠금을 쥔다. migration Job은
   `lock_timeout` 5초라 그 사이 ALTER가 실패하고, 대기하던 마이그레이션이 함께 되감긴다(2026-10-07 v0.1.64~66).
   그래서 사람이 밤 :37~:59 빈틈을 골라 동기화한다(runtime §7). ADR 0081이 마이그레이션 든 병합을 자동 릴리스에서
   빼는 것도 같은 이유다.
2. **특정 시점 복구가 없다.** 되돌릴 수 있는 지점은 매시 덤프뿐이다. RPO는 1시간이고, 잘못된 UPDATE가 났다면
   직전 덤프 이후의 `app` 쓰기를 잃는다.
3. **재시작 4회.** 같은 시각에 cloudflared·Argo controller·grafana·openobserve도 4회씩 재시작했다. Postgres가 죽은
   것이 아니라 VM이 재부팅된 흔적이다. 단일 노드인 한 어떤 운영 방식도 이것을 막지 못한다.
4. **백업 파드가 NotReady로 보인다.** containerSet의 `prepare` 컨테이너가 끝나면 파드가 NotReady로 남는다. 실패가
   아니라 모양 문제이고, 덤프 방식을 걷어내면 함께 사라진다.
5. **무거운 화면 조회가 쓰기와 같은 인스턴스를 쓴다.** 노드가 하나라 복제본을 둬도 CPU·RAM·디스크는 같다(아래 결정 4).

검토한 방안은 다음과 같다.

| 방안 | 1 잠금 충돌 | 2 PITR | 운영 부담 | 판정 |
|---|---|---|---|---|
| **CloudNativePG** + Barman Cloud Plugin → R2 | 해결. 물리 base backup은 표 잠금을 쥐지 않는다 | WAL 연속 보관으로 됨 | operator·cert-manager·plugin이 는다 | **채택** |
| Zalando postgres-operator(Patroni+Spilo, WAL-G) | 해결 | 됨 | Spilo 전용 이미지, Patroni가 단일 노드에서 하는 일이 없다 | 기각 |
| Crunchy PGO(pgBackRest) | 해결 | 됨 | 배포 이미지의 이용 조건을 따로 검토해야 한다. pgBackRest repo host가 하나 더 생긴다 | 기각 |
| 관리형(AWS RDS 등) | 해결 | 됨 | 앱·수집이 집 VM에 있어 질의마다 인터넷 왕복이 낀다. 월 요금이 생기고 32GB VM 한 대 원칙과 어긋난다 | 기각(재해 복구 대상지로는 유지, 결정 6) |
| 현행 유지 + wal-g 사이드카를 손으로 얹기 | 해결 | 됨 | 이미지·스크립트·보존·감시를 우리가 계속 소유한다. 그 소유가 이번에 치우려는 '손으로 하는 운영' 자체다 | 기각 |
| 현행 유지 + 덤프 주기만 조정 | 안 됨 | 안 됨 | 0 | 기각 |

CloudNativePG를 고른 근거는 공식 문서에서 확인한 다음 사실이다.

- 백업은 base backup + WAL 보관 조합이고, 오브젝트 저장소 백업은 WAL 보관을 늘 켠다. PITR은 이 둘로 한다
  ([Backup](https://github.com/cloudnative-pg/cloudnative-pg/blob/main/docs/src/backup.md)).
- 내장 `barmanObjectStore`는 1.26부터 deprecated이고 1.32.0에서 빠진다. 새 구성은 처음부터 Barman Cloud Plugin으로
  하며, 플러그인은 CNPG 1.30 이상과 cert-manager를 요구한다
  ([plugin 설치](https://github.com/cloudnative-pg/plugin-barman-cloud/blob/main/web/docs/installation.mdx)).
- CNPG 밖의 PostgreSQL을 옮겨 올 때는 `pg_basebackup` bootstrap을 권하지 않고 논리 import(`initdb.import`, `pg_dump`
  기반)를 권한다. 다운타임을 줄이려면 schema-only import + `Subscription`(논리 복제) 길이 있다
  ([Database import](https://github.com/cloudnative-pg/cloudnative-pg/blob/main/docs/src/database_import.md),
  [Bootstrap](https://github.com/cloudnative-pg/cloudnative-pg/blob/main/docs/src/bootstrap.md)).
- R2는 최근 boto3의 checksum 헤더와 맞지 않는 사례가 보고돼 있다. 플러그인 `ObjectStore`의 sidecar env에
  `AWS_REQUEST_CHECKSUM_CALCULATION=when_required`, `AWS_RESPONSE_CHECKSUM_VALIDATION=when_required`를 두는 것이
  알려진 우회이고, 동작 보장은 없다([plugin #411](https://github.com/cloudnative-pg/plugin-barman-cloud/issues/411),
  [Barman cloud 문서](https://docs.pgbarman.org/release/3.16.0/user_guide/barman_cloud.html)). 그래서 이전 전 리허설에서
  R2로 WAL을 실제로 올리고 복원까지 해 보는 것을 통과 조건으로 둔다.

## Decision

1. **운영 PostgreSQL은 CloudNativePG `Cluster` 하나(`instances: 1`)로 둔다.** operator, cert-manager, Barman Cloud
   Plugin은 Argo CD Application으로 설치한다(`infra/platform/`). `Cluster`·`ObjectStore`·`ScheduledBackup`은 `infra/base`가
   소유하고 Argo CD가 배포한다. 원칙 9(Argo CD는 배포)는 그대로다.
2. **백업은 WAL 연속 보관 + 주 1회 base backup이며 R2 `backup/postgres-cnpg/`에 둔다.** 보존은 30일이다. RPO는
   1시간에서 WAL 한 조각 단위로 줄고, `archive_timeout`(기본 5분)이 쓰기가 적은 밤의 상한이 된다. PITR은 보존 기간
   안 아무 시각으로 된다. 매시 `pg_dump` CronWorkflow `eatbid-db-backup`은 이전이 안정된 뒤(계획 §6) 없앤다.
3. **사용자 상태(`app`)만은 논리 덤프를 하루 한 번 따로 둔다.** 물리 백업은 같은 major·같은 구조로만 복원된다. 크기가
   작은 `app` 스키마를 `pg_dump --schema=app`로 매일 떠 두면, 다른 major·다른 호스팅으로도 옮길 수 있는 독립 사본이
   된다(ADR 0012의 "독립 위치"). 이 덤프는 `app`만 읽으므로 마이그레이션과 부딪히는 시간이 몇 초다.
4. **읽기 복제본은 두지 않는다.** 노드가 하나라 복제본은 같은 RAM·CPU·디스크를 나눠 쓴다. 장애 조치도, 읽기 분리의
   실익도 없고 메모리만 3~4GB 더 쓴다. 무거운 화면 조회는 먼저 `pg_stat_statements`로 재고(다른 작업이 맡음) 질의를
   고친다. 두 번째 노드가 생기면 `instances: 2`로 올리고, 그때 복제본이 장애 조치와 읽기 분리를 함께 준다.
5. **메모리는 지금처럼 requests만 두고 limit을 두지 않는다.** CNPG 문서는 Guaranteed QoS(requests=limits)를 권한다.
   하지만 이 노드에서 한도에 닿으면 OOM killer가 진실의 주인을 죽여 제품 전체가 멎는다(`app.yaml`의 기존 판단).
   `shared_buffers` 등 parameter는 `Cluster.spec.postgresql.parameters`로 옮기고 값은 바꾸지 않는다.
6. **재해 복구 대상지는 R2의 같은 백업이다.** 다른 쿠버네티스(AWS cold standby 포함)에 같은 `Cluster`를
   `bootstrap.recovery`로 세우면 된다. 관리형 DB로 갈 일이 생기면 결정 3의 `app` 덤프와 R2 raw 재처리가 그 길이다.
7. **이전은 논리 import로 하고, 쓰기를 멈춘 밤 창 하나에 끝낸다.** PostgreSQL major는 16을 유지한다. 한 번에
   바꾸는 것을 줄이려는 것이고, major 상향은 이전 뒤 별도 결정이다. 절차·다운타임·되돌리기는 이전 계획이 소유한다.
8. **접속 이름 `postgres:5432`는 그대로 둔다.** server·web·dataplane·Grafana·provisioning이 이 이름을 쓴다. 기존
   Service `postgres`의 selector를 CNPG primary 파드로 바꾸고, 앱 설정은 건드리지 않는다.

## Consequences

- 마이그레이션 동기화에서 "백업 빈틈 고르기"가 사라진다. `pg_dump`의 30분 잠금이 없어지므로 ADR 0081이 마이그레이션
  든 병합을 보류하는 근거 하나가 약해진다. 보류 자체를 풀지는 따로 정한다(history marts·poll-open 잠금은 남는다).
- 새로 소유하는 것: operator·plugin·cert-manager 업그레이드(CNPG minor는 보통 3~4개월마다 나온다). 1.32에서 내장
  barman이 빠지므로 처음부터 plugin으로 깔아 그 이전 작업을 피한다.
- 단일 인스턴스라 operator 업그레이드·이미지 교체·재시작이 필요한 parameter 변경은 짧은 중단(수십 초)을 만든다.
  지금 `Recreate`와 같은 대가다. 무인으로 굴러가게 하되 시각은 밤으로 둔다(`primaryUpdateStrategy`는 계획 §5).
- 백업 감시(`backup-freshness`, `monitoring/backup.py`)는 R2 `hourly/` 목록 대신 CNPG가 내보내는 마지막 WAL 보관
  시각·마지막 base backup 시각을 본다.
- 복원 리허설(`tools/ops/restore-drill.sh`)은 덤프 받기에서 "R2에서 새 `Cluster`를 recovery로 세우기"로 바뀐다.
- `pgdata` PV의 reclaimPolicy `Delete`는 CNPG로 가도 `local-path` 기본값이면 같다. 이전 창에서 옛 PV를 되돌리기용으로
  남기려면 먼저 `Retain`으로 바꿔야 한다(계획 §3). 이 위험은 이전과 무관하게 지금도 있다.
- 노드 재부팅(재시작 4회)은 이 결정으로 고쳐지지 않는다. 원인 조사는 따로 한다.
