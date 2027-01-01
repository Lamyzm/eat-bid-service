---
id: INCIDENT-RUNBOOK
status: active
canonical_for: incident-first-response-index
last_reviewed: 2026-12-10
review_trigger: new-incident-type-runbook-move-or-host-cluster-change
---

# 사고 대응 — 첫 10분과 갈래별 진단 순서

혼자 운영하는 사람이 사고를 만났을 때 **무엇부터 볼지**만 정한다. 자세한 절차는 이미 다른 runbook에 있고 여기서는
그 자리로 보낸다. 새 절차를 여기에 쓰지 않는다 — 갈래가 생기면 그 절차의 권위 문서에 쓰고 이 표에 줄만 더한다.

이 문서의 명령은 모두 읽기다. 운영을 바꾸는 일(재시작·sync·Secret 회전·복원)은 각 링크 문서의 절차를 따르고,
운영 클러스터(`eatbid-prod`)·운영 DB를 바꾸는 명령은 agent hook이 사람에게 묻는다.

## 1. 첫 10분

1. **무엇이 안 되는지 한 줄로 적는다.** 사이트가 안 열림 / 확장 값이 안 나옴 / 수집이 멈춤 / 개인정보가 샜다는 신호 —
   넷 중 하나로 고른다. 개인정보 유출 신호면 다른 일보다 먼저 §6으로 간다(72시간 시계가 지금부터 돈다).
2. **시각을 적는다.** 처음 알아챈 시각(KST)과 무엇으로 알았는지(텔레그램 경보, Better Stack 심장박동, 사용자 전화).
   §6의 72시간도, 뒤의 사건 기록도 이 시각에서 센다.
3. **바깥에서 본다.**
   ```powershell
   curl.exe -sS -o NUL -w "%{http_code}`n" https://eatbid.net/
   ```
4. **클러스터에 닿는지 본다.** 닿지 않으면 호스트·VM 문제다(§2.1).
   ```powershell
   kubectl --context eatbid-prod -n eatbid get pods -o wide
   ```
5. **열린 위반을 본다.** `pnpm ops:status`가 감시 원장·상태 보고·지금 클러스터 판정을 한 장으로 낸다(원장 표 그대로는 `pnpm ops:status:sql`). 그 다음은
   [`diagnosis-map.md`](diagnosis-map.md)의 증상별 질의다.
6. **고치기 전에 원인인지 잰다.** 급해서 멈춘 backfill이 자물쇠를 쥔 채 죽어 21시간을 멈춘 적이 있다. 멈추기·재시작도
   상태를 바꾸는 일이다([`collection-runbook.md`](collection-runbook.md) §4.3.2).
7. **고객에게 한 줄 먼저 알린다.** 원인을 다 알기 전이라도 "지금 값이 안 나옵니다, 고치는 중입니다, ○시에 다시
   알리겠습니다" 한 줄을 전화·문자로 보낸다. 공개 상태 페이지는 없다. 번호를 어디서 찾는지는 §8 표다.

## 2. 사이트가 안 열림

순서는 바깥에서 안으로다. 앞 단계가 정상이어야 다음 단계를 본다.

| 단계 | 보는 것 | 명령(읽기) | 이상하면 |
|---|---|---|---|
| 1 | 호스트·VM이 살아 있나 | `kubectl --context eatbid-prod get nodes` | §2.1 |
| 2 | Cloudflare 터널 | `kubectl --context eatbid-prod -n eatbid get pods -l app=cloudflared` | 터널 자격·ID는 `infra/base/tunnel.yaml` 머리말 |
| 3 | server·web | `kubectl --context eatbid-prod -n eatbid get deploy server web` | 실패 파드 `kubectl logs --previous`, 로그는 OpenObserve([`diagnosis-map.md`](diagnosis-map.md) §0) |
| 4 | DB | `kubectl --context eatbid-prod -n eatbid get pods -l app=postgres` | §4 |
| 5 | 방금 배포했나 | Argo CD Application 상태, 마지막 release tag | 되돌리는 PR 병합(ADR 0081·0086, §8) |
| 6 | 배포가 migration에서 기다리나 | `kubectl --context eatbid-prod -n eatbid logs job/eatbid-migration \| Select-String "migration_(lock|deferred)"` | 잠금 재시도 중이거나 백업이 끝나기를 기다리면(`migration_deferred`) 최대 55분 기다린다. 막은 세션과 실패 뜻은 [`runtime-and-deployment.md`](../architecture/runtime-and-deployment.md) "마이그레이션은 잠금을 다시 시도하므로" |

### 2.1 호스트·VM 재시작

운영 VM을 품은 호스트 Windows가 Windows Update로 스스로 재시작한 기록이 넷 있다(이벤트 1074: 2026-10-14·11-11·12-04·12-09,
12-09는 약 6분 끊김, 매시 백업 한 회차 빠짐). 무인 복구되므로 보통 할 일은 확인뿐이다.

1. VM 부팅 기록: VM에 ssh로 들어가 `last -x reboot shutdown | head`. 접속 방법은
   [`k3s-hyperv-vm.md`](k3s-hyperv-vm.md) §1이다.
2. 호스트 재시작 주체: 호스트 PowerShell에서 `Get-WinEvent -FilterHashtable @{LogName='System';Id=1074} -MaxEvents 5`.
   `MoUsoCoreWorker.exe`면 Windows Update다.
3. 복구 뒤 확인: 파드가 다 Ready인지, Argo cron이 놓친 회차를 따라잡았는지, 자물쇠가 남지 않았는지
   ([`collection-runbook.md`](collection-runbook.md) §4.4 — `eatbid-lock-release`가 10분마다 푼다).
4. 백업 빈칸: 다음 매시 회차가 성공했는지 본다([`backup-and-restore.md`](backup-and-restore.md) §3).

12-09 뒤 자동 업데이트를 껐다(#441). 패치 방식과 정전·VM 미기동·PVC 삭제·R2 정지·호스트 상실 갈래는 [`host-maintenance-and-recovery-drills.md`](host-maintenance-and-recovery-drills.md)(초안)에 있다.

## 3. 수집이 멈춤

텔레그램 경보가 `cron-workflow:*`·`stuck-lock:*`·`source-hold`로 오거나 새 공고가 안 보일 때다.

| 증상 | 먼저 볼 곳 |
|---|---|
| 어느 창이 왜 막혔나 | [`diagnosis-map.md`](diagnosis-map.md) §2 "어느 창이 막혔나" |
| 자물쇠(semaphore) 교착 | [`collection-runbook.md`](collection-runbook.md) §4.4 |
| eaT가 403·429로 막음 | [`collection-runbook.md`](collection-runbook.md) §4.6 `source-hold`, 그리고 [`eat-source-terms.md`](eat-source-terms.md) |
| capture·normalize 단계가 죽음 | [`collection-runbook.md`](collection-runbook.md) §4.2·§4.3 |
| 발행 실패 창 | [`collection-runbook.md`](collection-runbook.md) §1·§4.5 |
| 감시 자체가 멈춤 | `monitoring.round`의 마지막 시각이 30분보다 오래됐으면 감시가 멈춘 것이다. Better Stack 심장박동이 밖에서 울린다 |

예약을 멈출 때는 git으로만 한다([`collection-runbook.md`](collection-runbook.md) §4.3.3). `kubectl`로 suspend하면
다음 Argo 동기화가 되돌린다.

## 4. DB가 이상함 — 복구

1. 파드 상태와 마지막 로그: `kubectl --context eatbid-prod -n eatbid logs deploy/postgres --tail=50`.
   정상 종료 뒤 재기동이면 `database system was shut down at ...`이 보이고 복구(recovery)가 없다.
2. 디스크: VM 안 `df -h`. 지운 행은 파일을 줄이지 않는다([`diagnosis-map.md`](diagnosis-map.md) "mart가 왜 크나").
3. **되살려야 하면, 복원보다 먼저 두 가지를 붙잡아 둔다.**
   - **마지막 정상 덤프를 이 PC로 받는다.** 매시 회차는 계속 돌며 48시간 지난 `hourly/`를 지운다
     ([`backup-and-restore.md`](backup-and-restore.md) §2). 망가진 상태가 이틀을 넘기면 정상 덤프가 다 사라진다.
     복원 지점으로 쓸 객체 이름을 골라 `tools/ops/restore-drill.sh download <이름>`으로 받는다. R2 읽기뿐이고 자격은
     스크립트가 Infisical의 `eatbid-r2` 값으로 채운다. 받은 이름을 사건 기록에 적는다.
   - **지금 상태를 증거로 뜬다(사람이 한다).** 마지막 덤프 뒤에 쓰인 `app` 행과 원인 증거는 망가진 DB 안에만 있고,
     복원이 덮어쓰면 되찾을 길이 없다. `argo submit -n eatbid --from cronwf/eatbid-db-backup`으로 한 회 더 뜬다.
     이 덤프는 정상 덤프와 같은 꼴로 `hourly/`의 **최신**이 되고 `backup-freshness`도 정상 백업으로 센다. 그래서
     이 뒤로 `restore-drill.sh download`를 이름 없이 부르면 망가진 덤프를 받는다 — 복원은 앞에서 받은 정상 덤프로만
     한다. 이 덤프의 이름도 "사고 시점, 복원 지점 아님"으로 사건 기록에 적는다. 수동 제출은 `concurrencyPolicy: Forbid`의
     보호를 받지 않으므로 매시 :05 회차가 끝난 뒤 띄우고, KST 03시대는 피한다(그 회차의 덤프는 `daily/`에도 30일 복사된다).
     덤프 시간은 2026-09 주석의 40분 남짓 말고 실측이 없고 시한은 90분이다. DB가 열리지 않아 `pg_dump`가 실패하면 증거
     덤프는 건너뛴다(VM 디스크의 `pgdata`는 건드리지 않고 둔다).
4. 고객 기록의 5분 사본(`backup/postgres/app/recent/`)도 48시간이 지나면 지워진다. 사고 시각 바로 앞의 것을 함께 받는다.
   덮는 순서는 [`backup-and-restore.md`](backup-and-restore.md) §4.4다.
5. 그다음 [`backup-and-restore.md`](backup-and-restore.md) §4다. 먼저 §4.1 일회용 DB 리허설로 덤프가 열리는지
   보고, 운영 복원(§4.2)은 사람이 정한다. 원본에서 다시 만들 수 없는 것은 `app`(사용자 상태)뿐이다.
6. 손실 허용치는 `app`이 5분(5분 사본), 나머지가 1시간(매시 덤프)이다. 그 사이 관측은 R2 raw와 `daily-reconcile`이 다시 받는다.
7. **보안 사고 뒤의 복원이면 복원된 DB 안의 세션도 끊는다.** 덤프에는 그 시점의 로그인 세션이 그대로 들어 있다.
   §6.1의 세션 무효화를 복원 뒤에 한 번 더 한다.

## 5. 확장에 값이 안 나옴

| 패널에 보이는 것 | 뜻 | 볼 곳 |
|---|---|---|
| 값을 읽지 못했어요 | 서버에 닿지 못했거나 5xx | §2의 server 단계 |
| 입금 확인 전 | 그 사업장이 이용권·학습 맞춤 밖 | 운영자 화면의 계정 이용권(ADR 0089) |
| 아직 계산 전이에요 | 그 공고가 값을 만들지 않음(하한 90 아님, 기초금액 미관측) 또는 값 갱신이 밀림 | [`collection-runbook.md`](collection-runbook.md) §4.12 `learned-pick-value-lag` |
| 새 버전이 필요해요 | 서버의 최소 버전 스위치가 이 확장을 막음 | §5.1 |

### 5.1 확장 옛 버전 차단 스위치

옛 확장이 잘못된 값을 넣거나 바뀐 eaT 화면을 잘못 읽는 사고가 나면, 서버 설정 하나로 그 버전 아래를 멈춘다(#488).

- **스위치:** server 환경변수 `EXTENSION_MINIMUM_VERSION`(크롬 manifest 버전 꼴, 예 `0.2.0`). 없으면 꺼짐이다.
  운영 값은 `infra/envs/prod/patches/server-secret-env.patch.yaml`의 server env에 한 줄로 더하고 PR로 병합한다 —
  Argo CD가 server를 다시 띄우면 켜진다. `kubectl set env`로 바꾸면 다음 동기화가 되돌리므로 쓰지 않는다.
- **동작:** 확장 패널은 모으기를 시작할 때 `GET /api/v1/extension/compatibility?version=<manifest 버전>`을 먼저
  묻는다. `update-required`면 세션·등록·값을 하나도 묻지 않고 eaT 관측도 남기지 않으며 "새 버전이 필요해요"와
  업데이트 단추만 보인다. 단추는 웹 스토어의 새 버전을 받아 바로 적용한다.
- **막히지 않는 경우:** 서버가 답하지 않거나(끊김·옛 server의 404) 모양이 다르면 막지 않는다. 그리고 이 판정을
  묻는 코드가 들어가기 전에 나간 확장(`0.1.0`)은 묻지 않으므로 이 스위치로 막을 수 없다. 그 버전의 쓰기(eaT 관측)는
  `CORS_ORIGINS`의 확장 origin을 빼면 막히지만 읽기(값)는 막히지 않는다.
- **순서:** 고친 새 버전을 웹 스토어에 먼저 올리고 게시를 확인한 뒤 스위치를 켠다. 거꾸로 하면 사용자가 받을
  새 버전이 없어 모두 멈춘다. 스토어 절차는 `apps/extension/STORE.md`다.

## 6. 개인정보 유출 — 72시간

근거: 「개인정보 보호법」 제34조, 시행령 제39조(통지)·제40조(신고), 2026-09-11 시행본. 확인 2026-12-10, 국가법령정보센터와
개인정보보호위원회 유출신고 안내. 법이 바뀌면 이 절을 다시 확인한다.

우리가 가진 개인정보는 `app` 스키마의 계정(Google 로그인 이메일·이름), 연락받을 사람의 이름과 전화번호, 등록 사업자번호와
사업장 위치다. 쿠키·`DATABASE_URL`·덤프가 새는 것도 이 정보가 새는 길이다.

### 6.1 첫 시간

1. **알게 된 시각을 적는다.** 통지·신고 기한 72시간은 "유출됐음을 알게 되었을 때"부터 센다.
2. **새는 길을 막는다.** 새 자격으로 바꾸고(유출된 비밀은 [`accounts-and-secrets.md`](accounts-and-secrets.md)의
   갱신 경로), 공개된 곳을 내린다. 긴급 조치가 필요하면 통지는 그 사유가 풀린 뒤 즉시 할 수 있다(시행령 제39조 ① 1호).
   **로그인 세션을 모두 끊는다.** 세션은 `app.auth_session` 행이고, server는 그 행을 서명한 쿠키로 60초 동안 캐시한다
   (`apps/server/src/platform/auth/auth-instance.ts`의 `cookieCache`). 두 길이 있고 둘 다 운영 쓰기라 사람이 한다.
   - **행 삭제:** DB 소유자 자격으로 `delete from app.auth_session;`(접속은 `kubectl --context eatbid-prod -n eatbid exec
     deployment/postgres -- psql -U eatbid -d eatbid -c "<sql>"`, 서버의 앱 역할로는 권한이 없다). 늦어도 1분 뒤 모두 다시
     로그인해야 한다.
   - **즉시 끊기:** `BETTER_AUTH_SECRET`(`eatbid-auth` 수동 Secret)을 새 값으로 바꾸고 **server를 다시 띄운다**
     (`kubectl --context eatbid-prod -n eatbid rollout restart deploy/server`). 값은 시작할 때 한 번 읽으므로 Secret만
     바꾸면 아무것도 끊기지 않는다. 회전하면 진행 중인 Google 로그인도 처음부터 다시 해야 한다. 수동 Secret이라 복구
     사본도 같이 맞춘다([`accounts-and-secrets.md`](accounts-and-secrets.md) §2·§3).
3. **증거를 남긴다.** 로그(OpenObserve, R2 `workflow-logs/`), 접근 기록, 시간선. 지우지 않는다.
4. **범위를 잰다.** 어떤 항목이, 몇 명의, 언제부터.

### 6.2 정보주체 통지 — 한 명이라도

유출이 확인되면 72시간 안에 서면·이메일·문자 등으로 알린다. 내용이 다 확인되지 않았으면 확인된 것부터 먼저 알리고
나머지는 확인되는 대로 알린다(시행령 제39조 ②). 담을 것(법 제34조 ①): 유출된 항목, 시점과 경위, 정보주체가 할 수
있는 피해 최소화 방법, 우리의 대응과 피해 구제 절차, 신고·상담 연락처.

### 6.3 신고 — 셋 중 하나면

다음 중 **하나라도** 해당하면 72시간 안에 개인정보보호위원회 유출신고시스템(brss.pipc.go.kr, 접수는 한국인터넷진흥원)에
신고한다. 문의는 국번 없이 118이다.

1. 1천 명 이상의 개인정보가 유출됐다.
2. 민감정보 또는 고유식별정보가 유출됐다.
3. **해킹 등 외부의 불법 접근으로 유출됐다.** 우리 규모에서는 이것이 가장 흔한 갈래다 — 한 명이라도 해당한다.

경로를 확인해 회수·삭제해서 권익 침해 가능성이 현저히 낮아졌으면 신고하지 않을 수 있다(시행령 제40조 ① 단서).
판단이 서지 않으면 신고하는 쪽으로 한다. 미신고는 과태료 대상이다.

## 7. 끝난 뒤

- 사건 기록을 남긴다: 시간선(UTC·KST), 원인(확실/추정 구분), 영향(사이트 끊긴 시간, 빠진 백업 회차, 수집 공백),
  **감시가 왜 먼저 못 잡았나**(사람·고객이 먼저 알았다면 어느 경보가 없었나), 재발 방지 제안. 2026-12-09 호스트 재시작
  기록이 본보기다.
- 재발 방지는 GitHub issue로 만든다. 감시 빈틈은 경보 하나를 더하는 issue로 따로 둔다. 이 문서의 표에 새 갈래가
  생겼으면 줄을 더한다.

## 8. 미리 채워 둔 곳

사고 중에 찾지 않도록 자리만 모은다. 값(비밀번호·키)은 여기에 쓰지 않는다.

| 무엇 | 어디 |
|---|---|
| 고객 이름과 전화번호 | 고객이 남긴 번호가 `app.workspace_contact_phone`에 있고 운영자 고객 화면에 나온다. 이름은 가입 화면(#698)이 나간 뒤에 가입한 고객만 있다. 사이트가 죽으면 둘 다 못 볼 수 있다. 사장님 휴대폰 연락처에 미리 저장해 둔다 |
| 최근 배포 되돌리기 | 되돌리는 PR을 병합하면 그것이 다시 자동 릴리스가 된다(ADR 0081·0086). 마이그레이션은 되돌리지 않는다 |
| 로그인 세션 모두 끊기 | §6.1 2번(`app.auth_session` 삭제, 즉시면 `BETTER_AUTH_SECRET` 회전 + server 재시작) |
| 수집 멈추기 | git으로 예약 suspend([`collection-runbook.md`](collection-runbook.md) §4.3.3) |
| 확장 옛 버전 막기 | §5.1 `EXTENSION_MINIMUM_VERSION` |
| 비밀과 외부 계정 목록 | [`accounts-and-secrets.md`](accounts-and-secrets.md) §1·§2 |
| 복원 | 이 문서 §4 3번(정상 덤프를 이 PC로 받기·증거 덤프) 다음 [`backup-and-restore.md`](backup-and-restore.md) §4 |
| 유출 신고 | §6.3(brss.pipc.go.kr, 118) |

아직 없는 대비(바깥 HTTP 업타임 점검, 오프사이트 백업 사본, 접속기록, 상태 페이지)와 그 결정 대기는
[`guide-audit/d-infra-operations.md`](../architecture/guide-audit/d-infra-operations.md)가 모은다.
