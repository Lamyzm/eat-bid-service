# 운영 PostgreSQL CloudNativePG 이전 계획

> 이 문서는 [ADR 0085](../../adr/0085-postgres-on-cloudnativepg.md)(Proposed)의 실행 계획 초안이다. ADR이 승인되기
> 전에는 아무 단계도 실행하지 않는다. 승인 뒤 단계마다 issue를 따로 만들고, 완료 상태는 그 issue가 소유한다.

**목표:** 매시 `pg_dump`를 걷어내고, 운영 Postgres를 CNPG `Cluster` 한 인스턴스로 옮긴다. R2로 WAL을 계속 보관해
특정 시점 복구를 얻는다. 접속 이름 `postgres:5432`와 major 16, 지금의 메모리 설정은 그대로 둔다.

**전제:** 운영 노드는 하나다(VM 12 vCPU·24GB·300GB). 이 계획은 가용성을 높이지 않는다. 바뀌는 것은 백업·복구와
"백업 빈틈을 사람이 고르는 일"이다.

## 1. 먼저 잴 것(읽기만, 사용자 승인 뒤)

이전 시간과 디스크는 DB 크기로 정해진다. 마지막 기록은 2026-10-08 디스크 52.5GB이고, 그 뒤 6년 백필이 약 46GB를
더한다는 추정이 있었다. 지금 크기를 모르고 시간을 약속하지 않는다.

| 잴 것 | 방법 | 쓰는 곳 |
|---|---|---|
| DB 전체·스키마별 크기 | `pg_database_size`, `pg_total_relation_size`를 스키마로 묶는다 | 다운타임, 디스크 |
| `app` 스키마 크기 | 같은 질의 | 매일 `app` 덤프 시간(ADR 결정 3) |
| 시간당 WAL 생성량 | `pg_stat_wal`을 한 시간 간격으로 두 번 | R2 비용, 보관 대역폭 |
| 노드 디스크 여유 | `df` on VM | import는 새 PGDATA 안 `dumps/`에 덤프를 잠시 둔다 |
| 최근 hourly 덤프 크기 | R2 `backup/postgres/hourly` 목록 | 현재 비용 기준선 |

DB 질의는 운영 DB 읽기라 사용자에게 먼저 묻는다(이 계획 작성 세션은 `kubectl get`만 썼다).

## 2. 리허설(운영 무변경)

dev 클러스터나 이 PC의 일회용 k3d에서 한다. 원본은 R2의 최신 daily 덤프다.

1. cert-manager → CNPG operator(1.30 이상, 설치 시점 최신 안정판) → Barman Cloud Plugin 순으로 설치한다.
2. 덤프를 복원한 평범한 `postgres:16` 파드를 하나 세워 "옛 Deployment" 역할을 맡긴다.
3. `Cluster`를 `bootstrap.initdb.import`(type `monolith`, databases `["eatbid"]`, roles 목록 명시)로 만든다.
   `pgRestoreExtraOptions: ["--jobs=8"]`를 준다.
4. 통과 조건(전부 실측으로 적는다):
   - import 소요 시간. 2026-10-10 호스트 이전 때는 덤프 7.2GB에 `pg_dump` 16분, `pg_restore -j 8` 23분이었다.
   - 표 행 수가 원본과 같다(호스트 이전 때 쓴 80개 표 대조를 다시 쓴다).
   - 역할이 넘어왔다. `eatbid_migrator`·`eatbid_api`·`eatbid_grafana` 등의 로그인과 비밀번호, 그리고 database 권한(`GRANT
     ... ON DATABASE`)을 확인한다. 호스트 이전 때 이것이 빠져 migration Job이 `CREATE SCHEMA drizzle`에서 11분 멈췄다.
     CNPG import는 imported role에서 `SUPERUSER`를 뗀다. 지금 database 소유자 `eatbid`는 이미지가 만든 superuser라,
     소유자 자격으로 도는 provisioning Job·백업이 superuser 없이 되는지 확인한다.
   - migration Job과 provisioning Job이 새 `Cluster`에 대고 초록으로 돈다.
   - **R2로 WAL이 실제로 올라간다.** `ObjectStore`의 sidecar env에 checksum 우회 두 줄을 넣은 채로 확인한다. 안 되면
     여기서 멈추고 ADR을 다시 연다.
   - base backup 하나와 그 뒤 WAL로 **특정 시각 복원**을 해서, 그 시각 이후에 넣은 행이 없음을 확인한다.
   - 백업이 도는 동안 `ALTER TABLE`이 `lock_timeout 5s` 안에 끝난다(잠금 충돌이 사라졌다는 증거).
5. 리허설 결과로 §4의 다운타임 칸을 채운다. import가 90분을 넘으면 §4의 대안(논리 복제)을 검토한다.

## 3. 전환 전 준비(운영, 쓰기 중단 없음)

1. **옛 PV를 `Retain`으로 바꾼다.** 지금 `pgdata` PV는 `local-path`의 `Delete`라 PVC를 지우면 데이터 디렉터리도
   지워진다. 되돌리기용으로 남기려면 이 단계가 먼저다. 이전을 안 하더라도 바꿀 만한 위험이다.
2. cert-manager·CNPG operator·plugin을 Argo CD Application으로 운영에 설치한다. operator만 설치해서는 기존
   Postgres에 아무 일도 일어나지 않는다.
3. R2 자격을 `ObjectStore`가 읽는 Secret으로 준비한다. 다른 작업이 진행 중인 External Secrets 전환과 경로를
   맞춘다. `backup/postgres-cnpg/` prefix 쓰기 권한이 필요하다.
4. 전환 밤 창을 정한다. 평일 poll-open(08~19시)과 history marts(07·12·16·20시 :40)를 피한다. 백필·replay·mart 예약은
   git에서 `suspend: true`로 바꾸는 커밋을 미리 만든다. kubectl suspend는 Argo 동기화가 되돌린다.

## 4. 전환(밤 창 하나)

| 단계 | 내용 | 예상 시간 |
|---|---|---|
| 1 | 예약 정지 커밋을 동기화하고, 도는 workflow가 끝나기를 기다린다 | 10~30분 |
| 2 | `server`·`web`를 0으로 줄인다(쓰기 중단, 사이트 점검 화면) | 1분 |
| 3 | 마지막 `pg_dump` 한 벌을 R2 `backup/postgres/pre-cnpg/`에 둔다(되돌리기 보험) | 리허설 실측 |
| 4 | `Cluster`를 import bootstrap으로 만든다 | 리허설 실측(호스트 이전 기준 40분 남짓 + 늘어난 크기만큼) |
| 5 | 행 수·역할·권한 대조, migration·provisioning Job 실행 | 15분 |
| 6 | Service `postgres`의 selector를 CNPG primary로 바꾸고 옛 Deployment를 0으로 줄인다(지우지 않는다) | 2분 |
| 7 | `server`·`web`를 되살리고 로그인·/work·운영 화면을 확인한다 | 10분 |
| 8 | 첫 base backup을 손으로 한 번 돌리고 WAL 보관이 초록인지 본다 | DB 크기에 비례 |
| 9 | 예약 정지 커밋을 되돌린다 | 5분 |

쓰기 중단은 2~7단계이고, 리허설 전 추정은 **1~2시간**이다. 그동안 잃는 것은 사용자 쓰기뿐이다. 수집은 멈춰
있다가 다음 회차와 `daily-reconcile`이 소스에서 다시 받는다.

**대안: 논리 복제로 중단을 분 단위로 줄이기.** CNPG의 schema-only import + `Subscription` 길이다. 대가가 크다.
원본에 `wal_level=logical`을 켜야 해서 재시작이 한 번 들어간다. 모든 표에 replica identity가 필요하다. 시퀀스는
복제되지 않아 전환 때 맞춰야 하고, 파티션 표(`bid_submission`)에는 `publish_via_partition_root`를 고려해야 한다.
그리고 복제 기간 내내 DDL(마이그레이션)을 얼려야 한다. 1~2시간 밤 중단이 받아들여지면 쓰지 않는다.

`pg_basebackup` bootstrap은 쓰지 않는다. CNPG 문서가 CNPG 밖 원본에는 권하지 않는다.

## 5. 운영 설정(ADR 결정 2·4·5의 구체값)

- `instances: 1`, `primaryUpdateStrategy: unsupervised`, `primaryUpdateMethod: restart`. 복제본이 없어 switchover는 할 수
  없고, 재시작이 곧 중단(수십 초)이다.
- `postgresql.parameters`: `shared_buffers 2GB`, `effective_cache_size 6GB`, `work_mem 16MB`, `maintenance_work_mem 512MB`는
  지금과 같은 값이다. `archive_timeout`은 CNPG 기본 5분을 둔다.
- resources: `requests { cpu: 500m, memory: 3Gi }`, limit 없음. 지금과 같다.
- `/dev/shm` 1Gi: 지금 Deployment가 EAT-304 때문에 둔 값이다. CNPG가 `/dev/shm`을 어떻게 잡는지 리허설에서
  확인하고, 병렬 VACUUM으로 재현해 본다.
- storage: `local-path`, 크기는 §1 실측의 2배 이상으로 적는다. WAL을 다른 볼륨에 둘지는 단일 디스크라 실익이 없어
  나누지 않는다.
- `ScheduledBackup`: 주 1회 일요일 03:10 KST. `retentionPolicy: 30d`.
- 매일 `app` 논리 덤프: 기존 `eatbid-db-backup` 템플릿을 `--schema=app`으로 좁히고 일 1회로 바꾼다. 파이프·성공
  표식 구조는 그대로 다시 쓴다.

## 6. 정리(전환 후 2주 안정 뒤)

1. 옛 Deployment·Service 정의를 저장소에서 지운다. 옛 PV는 보관 기간(기본 30일)이 지나고 사용자 확인 뒤 지운다.
2. 매시 `pg_dump`를 `app` 일 1회 덤프로 바꾼다. R2 `hourly/`는 2일 보존 규칙대로 스스로 비워지고, `daily/`는 30일 뒤
   비워진다.
3. 감시: `backup-freshness`를 CNPG 지표(마지막 WAL 보관 성공 시각, 마지막 base backup 시각)로 바꾼다.
4. `tools/ops/restore-drill.sh`와 `docs/operations/backup-and-restore.md`를 "R2에서 recovery `Cluster` 세우기"로 고친다.
5. `runtime-and-deployment.md` §7 "마이그레이션 동기화는 백업 빈틈에"를 지운다. ADR 0081의 마이그레이션 보류를 풀지
   다시 판단한다.

## 7. 되돌리기

| 시점 | 방법 | 잃는 것 |
|---|---|---|
| 전환 중(4단계~7단계) | `Cluster`를 지우고, 옛 Deployment를 1로, Service selector를 원래대로 | 없음(쓰기가 멈춰 있었다) |
| 전환 뒤 며칠 | 옛 PV(Retain)로 옛 Deployment를 되살리고, 그 사이 `app` 쓰기를 새 쪽에서 `pg_dump --schema=app --data-only`로 옮긴다 | `app` 외 테이블은 수집이 다시 채운다 |
| 옛 PV 정리 뒤 | R2 `pre-cnpg/` 덤프 + 일 1회 `app` 덤프로 평범한 Postgres를 다시 세운다 | 마지막 `app` 덤프 이후 |

## 8. 비용

| 항목 | 추정 | 근거·확인 |
|---|---|---|
| 상시 메모리 | +0.5GB 안팎(operator, cert-manager 셋, plugin, 인스턴스 sidecar) | 설치 뒤 `kubectl top`으로 확인. 노드는 지금 69% 사용 |
| 전환 중 메모리 | 새 인스턴스 3~5GB가 옛 것과 잠시 함께 돈다. 예약을 멈춰 백필 몫을 비우면 들어간다 | 리허설 실측 |
| 디스크 | 전환 중 DB 크기의 약 2.5배(옛 PGDATA + 새 PGDATA + import 덤프) | §1 실측. 노드 300GB |
| R2 | 지금(매시 전체 덤프 48벌 + 일 30벌)과 같은 자릿수, 월 수~십수 달러로 추정. R2는 저장 $0.015/GB-월, 내보내기 무료 | §1의 WAL 생성량으로 다시 계산 |
| 사람·에이전트 시간 | 리허설 1~2일, 운영 설치·준비 1일, 전환 밤 2~3시간, 정리·감시·문서 1일 | 단계별 issue |
| 돈(새 서비스) | 0. 모두 오픈소스이며 관리형 DB를 쓰지 않는다 | |

## 9. 사용자가 정할 것

1. ADR 0085를 승인할지(CNPG 한 인스턴스, 복제본 없음, 관리형 DB 기각).
2. 운영 DB 읽기 질의(§1 크기·WAL 측정)를 허락할지.
3. 옛 PV를 지금 `Retain`으로 바꿀지. 이전과 무관한 위험이라 먼저 해도 된다.
4. 전환 밤 창과 1~2시간 쓰기 중단(사이트 점검 화면)을 받아들일지. 안 되면 논리 복제 길(§4 대안)로 간다.
5. major 16 유지. 이전과 major 상향을 묶지 않는 것에 동의하는지.
6. 백업 보존 30일(PITR 창)이 맞는지.
