---
id: POSTGRES-CNPG-CUTOVER
status: draft
canonical_for: postgres-deployment-to-cloudnative-pg-cutover-procedure
last_reviewed: 2026-12-09
review_trigger: cnpg-or-barman-plugin-version-change-postgres-minor-change-or-cutover-done
---

# PostgreSQL → CloudNativePG 전환 runbook

ADR 0084 1단계("백업을 WAL로")를 ADR 0085(CloudNativePG 전환, 아직 Proposed)대로 한 밤에 끝내는 절차다.
매니페스트는 `infra/components/postgres-cnpg`(1단계 import)·`postgres-cnpg-switch`(2단계 접속 전환)·
`infra/platform/{cert-manager,cloudnative-pg,plugin-barman-cloud}.application.yaml`, 리허설·전환 도구는
`tools/ops/cnpg-rehearsal/`에 있다. 이 문서는 #374에서 리허설로 확인한 순서만 적는다.

## 1. 결론

- **쓰기 정지는 약 2시간으로 잡는다.** 그중 import(덤프+복원)가 65~75분이다. 덤프 30분과 복원(인덱스 만들기)
  40분이 반씩이다(§2).
- **창은 주말 밤 :40에 연다.** 평일 낮 정시 수집(poll-open 08~19시)·결과 줄(09~12시)이 없고, 매시 :05 백업이
  :35 전에 끝난 직후다. 사장님 투찰은 마감 11~15시간 전 저녁·밤이라, 다음 날 마감 공고가 적은 토요일 밤이 낫다.
- **되돌리기는 언제나 옛 Deployment를 1로 되살리는 것이다.** 옛 pgdata PVC는 지우지 않고 2주 둔다. 전환 뒤 새
  DB에 쓰인 사용자 상태는 `rollback-app-data.sh`가 옛 DB로 옮긴다(리허설 38초).
- **순서의 핵심: 전환 커밋을 auto-sync가 꺼진 동안 병합한다.** 켜진 채 병합하면 릴리스가 Cluster를 만들어 import가
  창 밖에서 시작되고, 2단계 selector가 같이 들어가 import가 끝나기 전에 접속 이름이 빈 DB로 넘어간다.

## 2. 리허설 실측(2026-12-09, 이 PC의 k3d)

| 단계 | 1.1GB 표본 | 62GB 운영 사본 | 메모 |
|---|---|---|---|
| platform 설치(cert-manager·operator·plugin) | 1분 27초 | — | 운영은 Argo 수동 sync |
| 1단계 import → Cluster healthy | 64~95초 | 2시간 19분 | 62GB 덤프가 Docker Desktop 호스트 프록시를 거쳐 98분. 복원 `-j8` 40분, ANALYZE 11초 |
| 같은 사본을 직결 `pg_dump -Fd -j8` | — | 30분(11.6GB) | 프록시 없는 덤프 속도. 운영 덤프 추정의 근거 |
| 대조(`verify-import.sh`) | 수십 초 | — | 표 79개 정확한 행 수, 역할, DB·스키마·표 134개·시퀀스 40개 권한, 정렬 순서 모두 일치 |
| 2단계 접속 전환 | 수 초 | — | Service selector와 옛 Deployment replicas 0 |
| migration Job / provisioning Job(새 DB, eatbid 비-superuser) | 9초 / 6초 | — | 둘 다 초록 |
| 앱 역할 5개 로그인(`login-check.sh`) | 통과 | — | Infisical의 DATABASE_URL 그대로 |
| 첫 base backup | 106~127초 | 측정 중 | 그 사이 ALTER 21번 최대 47ms(잠금 대기 없음) |
| PITR 새 Cluster 복구 | 68초 | — | 목표 시각 앞 행 있음, 뒤 행 없음 |
| 되돌리기(옛 Deployment Ready) | 23초 | — | 새 DB에 쓴 `app` 행을 옛 DB로 옮기기 38초 |
| 기존 시간별 pg_dump 백업(새 DB 대상) | 49초 | — | `eatbid` 역할로 그대로 됨 |

운영 추정: 덤프는 같은 노드의 파드끼리라 호스트 프록시가 없어 직결 실측 30분과 같게 본다.
복원 35~40분(2026-10-10 이전 때 41GB 복원 23분 실측과 비례), 앞뒤 확인·hook·접속 확인 30~40분 →
**쓰기 정지 약 2시간(1시간 45분~2시간 15분)**. 리허설에서 import가 만든 WAL은 약 690조각(11GB, gzip 전)이고 R2로 올라간다.

## 3. 리허설이 찾은 함정과 매니페스트가 막은 방법

| 함정 | 증상 | 막은 곳 |
|---|---|---|
| CNPG 이미지 minor가 원본보다 낮음 | 원본이 16.16이면 모든 열의 `pg_attver` 옵션 때문에 16.15 복원이 pre-data에서 멈춤 | `cluster.yaml` imageName digest 고정(16.15=운영 원본). 원본 이미지 고정은 후속 |
| 정렬 | 옛 alpine의 en_US.utf8은 바이트 순서. glibc en_US.UTF-8이면 ORDER BY가 바뀜 | `C.UTF-8` + `initdb.database` |
| 역할 상속 | import가 NOINHERIT를 INHERIT로 바꿈(server readiness 계약 위반) | `managed.roles` inherit false |
| 소유자 비밀번호 | initdb가 eatbid 비밀번호를 새로 만듦 | `initdb.secret` = InfisicalSecret `eatbid-pg-owner`(옛 bootstrap 값) |
| DB 수준 권한 | import가 database ACL을 옮기지 않음(migrator CREATE 소실) | `copy-database-acl.sh`(1단계 뒤 한 번) |
| pg_stat_statements | operator가 public에 만든 뷰가 PUBLIC 읽기 → readiness 503 | `postInitApplicationSQL`의 REVOKE |
| pg_read_all_stats | managed roles가 ADMIN OPTION 소속을 지움 → provisioning 권한 오류 | eatbid `inRoles`에 포함 |
| R2 계정 노출 | endpoint를 매니페스트에 적으면 공개 저장소에 계정 ID | sidecar env를 Secret `eatbid-r2`에서 |

## 4. 사전 준비(전환 주간, 운영에 쓰지 않는 것부터)

1. **ADR 0085를 Accepted로** 하고 이 PR을 병합한다. 병합만으로는 운영에 아무것도 생기지 않는다
   (`test_운영_overlay는_전환_커밋_전에는_CNPG를_담지_않는다`).
2. **운영 값 확인(읽기 전용, §9의 질의).** 노드 디스크 여유가 **90GB 이상**이어야 한다
   (새 DB 약 67GB + import 덤프 임시 파일 + WAL 여유). 모자라면 전환하지 않는다.
3. **R2가 plugin의 업로드를 받는지** 운영 자격으로 `r2-wal-probe.sh`를 돌린다(사용자, Infisical 로그인).
   "checksum 우회 있음"이 실패하면 전환을 멈추고 ADR 0085를 다시 연다.
4. **R2 접두사 `backup/postgres-cnpg/`가 비어 있는지** 본다. 비어 있지 않으면 plugin이 첫 WAL 보관을 거절한다.
   리허설을 다시 해 접두사를 썼다면 `serverName`을 바꾸거나 비운다.
5. **옛 pgdata PV의 reclaimPolicy가 Retain인지** 본다. Delete면 전환 전에 사용자가 Retain으로 바꾼다
   (PVC를 실수로 지워도 데이터가 남게).
6. **platform 셋을 설치한다**(쓰기 정지 없음, 낮에 해도 된다). 순서는 cert-manager → cloudnative-pg →
   plugin-barman-cloud. automated 정책이 없는 Application이라 적용 뒤 sync를 건다.

   ```powershell
   kubectl --context eatbid-prod apply -f infra/platform/cert-manager.application.yaml
   kubectl --context eatbid-prod -n argocd patch application cert-manager --type merge -p '{"operation":{"initiatedBy":{"username":"cnpg-cutover"},"sync":{"prune":true}}}'
   ```

   cloudnative-pg·plugin-barman-cloud도 같은 두 줄. 각 Application이 `Synced/Healthy`이고
   `kubectl --context eatbid-prod -n cnpg-system get deploy`가 둘 다 Ready면 끝.
7. **사장님께 점검 시각을 알린다**(사이트가 약 2시간 열리지 않는다).

## 5. 전환 밤

`K`는 `kubectl --context eatbid-prod`다. 각 단계의 "확인"이 맞지 않으면 다음으로 가지 않고 §6으로 간다.

| # | 할 일 | 확인 |
|---|---|---|
| 0 | (전날) **예약 멈춤 커밋**: `infra/base/workflows/` 중 backfill-advance·daily-reconcile·db-backup·history-marts·learned-pick-values·mart-reap·poll-open·poll-results·replay-advance를 `suspend: true`. expectation-check·lock-release는 켜 둔다. PR 병합 → 자동 릴리스 → 동기화 | `K -n eatbid get cronworkflow`의 SUSPENDED가 9개 true. kubectl로 suspend하면 다음 sync가 되돌린다 |
| 1 | :05 백업이 끝났는지 본다(그 회차 Workflow Succeeded, R2 `backup/postgres/hourly/` 새 객체). 돌고 있는 Workflow가 없는지 본다 | `K -n eatbid get wf --field-selector status.phase=Running` 비어 있음 |
| 2 | **app `eatbid`의 auto-sync를 끈다** | `K -n argocd get application eatbid -o jsonpath='{.spec.syncPolicy.automated}'`가 비어 있음 |
| 3 | 쓰기를 멈춘다: `K -n eatbid scale deploy/server deploy/web --replicas=0` | 두 Deployment 0/0. 옛 postgres는 1/1 그대로 |
| 4 | **전환 커밋 PR 병합**: `infra/envs/prod/kustomization.yaml`의 components에 `postgres-cnpg`·`postgres-cnpg-switch`를 더하고 0번의 suspend를 되돌린다. 자동 릴리스가 `deploy/prod`를 옮긴다 | `deploy/prod`가 그 릴리스 커밋. auto-sync가 꺼져 있어 클러스터는 그대로 |
| 5 | **1단계 손 적용**(그 릴리스 커밋의 파일): `K apply -f infra/components/postgres-cnpg/owner-secret.yaml` → `K -n eatbid get secret eatbid-pg-owner`가 생기면 `services.yaml`·`backup.yaml`·`cluster.yaml` 적용 | `K -n eatbid get cluster eatbid-pg -w`가 import 뒤 `Cluster in healthy state`. 65~75분. 진행은 `K -n eatbid logs -l cnpg.io/cluster=eatbid-pg -f` |
| 6 | 권한을 옮기고 대조한다: `CTX=eatbid-prod bash tools/ops/cnpg-rehearsal/copy-database-acl.sh` → `CTX=eatbid-prod bash tools/ops/cnpg-rehearsal/verify-import.sh` | verify가 exit 0(모든 줄 "일치"), `data_checksums=on`, `archive_mode=on`, `/dev/shm` 1G |
| 7 | **2단계 손 적용**: `K -n eatbid patch svc postgres --type json -p '[{"op":"replace","path":"/spec/selector","value":{"cnpg.io/cluster":"eatbid-pg","cnpg.io/instanceRole":"primary"}}]'` 다음 `K -n eatbid scale deploy/postgres --replicas=0` | `K -n eatbid get endpoints postgres`가 CNPG primary 파드 IP |
| 8 | **auto-sync를 다시 켠다**. sync가 wave 순서대로 migration(1)·provisioning(2)·server·web(3)을 세우고 예약을 되살린다 | `{.spec.syncPolicy.automated}`가 `{"prune":true,"selfHeal":true}`, app `Synced/Healthy`, 두 hook Job Complete |
| 9 | 접속과 백업 확인: `CTX=eatbid-prod bash tools/ops/cnpg-rehearsal/login-check.sh`, 사이트 로그인·/today 열기, `K -n eatbid get cluster eatbid-pg -o jsonpath='{.status.conditions}'`의 ContinuousArchiving=True, `K -n eatbid get backup`의 immediate base backup completed | 다섯 역할 모두 CNPG IP로 로그인, 화면 정상, WAL·base backup 성공 |

8번을 지나면 쓰기가 새 DB로 간다. auto-sync를 끈 채 밤을 끝내지 않는다 — 2번에서 끄고 8번에서 켜는 것까지가
한 사람의 한 창이다. 8번을 그 창에 못 하면 §6 되돌리기 뒤 auto-sync를 켜고 끝낸다.

## 6. 되돌리기

| 어디서 멈췄나 | 되돌리기 |
|---|---|
| 1~4 | `K -n eatbid scale deploy/server deploy/web --replicas=1`. 4를 병합했다면 그 커밋을 되돌리는 PR을 병합한 뒤 auto-sync를 켠다 |
| 5~6(import 실패·대조 불일치) | `K -n eatbid delete cluster eatbid-pg`(옛 DB는 손대지 않았다). 위와 같이 되돌림 커밋 → auto-sync. 원인을 고친 재시도는 다른 밤에, R2 `backup/postgres-cnpg/`를 비운 뒤 |
| 7~9(전환 뒤 문제) | auto-sync를 끄고 `K -n eatbid patch svc postgres --type json -p '[{"op":"replace","path":"/spec/selector","value":{"app":"postgres"}}]'`, `K -n eatbid scale deploy/postgres --replicas=1`(리허설 23초). 새 DB에 이미 쓰인 사용자 상태가 있으면 `CTX=eatbid-prod bash tools/ops/cnpg-rehearsal/rollback-app-data.sh app`. 되돌림 커밋 → auto-sync |

`rollback-app-data.sh`는 지정 schema를 옛 DB에서 비우고 새 DB 내용으로 한 transaction 안에서 채운다. `core`·`mart`
는 원본에서 다시 만들 수 있으므로 `app`만 옮기는 것이 기본이다.

## 7. 전환 뒤 2주

- 매시 pg_dump 백업(`eatbid-db-backup`)은 그대로 돈다. `backup-freshness` 감시도 그대로다. 2주 동안 WAL 보관·
  주 1회 base backup(일요일 03:10)·PITR 복구 연습이 한 번 이상 성공하면 시간별 pg_dump를 줄일지 정한다(별도 issue).
- 옛 `postgres` Deployment(0)와 pgdata PVC는 2주 뒤 별도 커밋으로 지운다. 그 전에는 지우지 않는다.
- CNPG가 기본값을 채운 필드로 app이 OutOfSync가 되면 그 필드를 매니페스트에 적는다(ignoreDifferences로 덮지 않는다).
- PITR 연습: `tools/ops/cnpg-rehearsal/pitr/recovery-cluster.yaml`의 목표 시각을 바꿔 다른 이름의 Cluster로 세운다.
  운영 Cluster에는 닿지 않으며 끝나면 지운다.

## 8. 사용자가 정할 것

1. 전환 날짜와 창(권장: 토요일 22:40 시작).
2. 운영 R2 자격으로 `r2-wal-probe.sh` 실행(Infisical 로그인 필요).
3. 창 동안 expectation-check 경보를 무시할지(수집이 멈췄다는 경보가 날 수 있다).
4. 옛 pgdata PV를 Retain으로 바꾸기(Delete인 경우).
5. WAL용 R2 토큰을 따로 둘지(지금은 `eatbid-r2`를 같이 쓴다)와 보존 기간(지금 30일). 용량 계산은 아래와 같다.
   - 운영 WAL 생성량 실측(2026-12-08 16:40 → 12-09 01:21 UTC, `pg_current_wal_lsn` 두 번): 8시간 41분에 15.8GiB,
     시간당 약 1.8GiB. 밤 백필 구간이 들어 있어 하루 44GiB는 상한 쪽 추정이다.
   - R2에 쌓이는 양: gzip 뒤 1/3~1/5로 보면 하루 9~15GiB, 30일 보존이면 WAL 270~450GiB. 여기에 주 1회
     base backup(gzip 약 12~15GB, 5벌)을 더하면 약 330~520GiB다. R2 저장 단가 $0.015/GB-월이면 월 $5~8이다.
     14일로 줄이면 절반쯤이다.
   - 요청 수: 16MiB 조각이 하루 약 2,800개, 월 약 8.5만 PUT이다. R2 무료 한도(Class A 월 100만) 안이다.
   - gzip 압축률은 운영 WAL로 재지 않았다. 전환 뒤 첫 주에 R2 `backup/postgres-cnpg/` 크기로 확인한다.
6. PR #356(pg-observe)과의 병합 순서. #356이 옛 Deployment에 인자를 더하면 Cluster parameter에도 같은 값이
   있어야 한다(계약 시험이 잡는다). 이 PR은 #356의 값을 이미 담았다.

## 9. 전환 전에 잴 운영 값(읽기 전용)

```sql
-- schema별 크기와 표·인덱스 비율
select n.nspname, pg_size_pretty(sum(pg_total_relation_size(c.oid))) total,
       pg_size_pretty(sum(pg_indexes_size(c.oid))) indexes
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r','p','m') and n.nspname not like 'pg_%' and n.nspname <> 'information_schema'
group by 1 order by sum(pg_total_relation_size(c.oid)) desc;
select pg_size_pretty(pg_database_size('eatbid'));
-- WAL 생성량: 한 번 찍고 1시간 뒤 다시 찍어 차이를 본다(평일 낮·밤 각각)
select now(), wal_bytes, wal_records from pg_stat_wal;
select version();
```

```powershell
kubectl --context eatbid-prod -n eatbid exec deploy/postgres -- df -h /var/lib/postgresql/data
kubectl --context eatbid-prod get pv -o custom-columns=NAME:.metadata.name,CLAIM:.spec.claimRef.name,POLICY:.spec.persistentVolumeReclaimPolicy,SIZE:.spec.capacity.storage
kubectl --context eatbid-prod -n eatbid get pod -l app=postgres -o jsonpath='{.items[*].status.containerStatuses[*].imageID}'
```

R2 `backup/postgres/hourly/` 최근 객체 크기도 본다(덤프 크기 추세).
