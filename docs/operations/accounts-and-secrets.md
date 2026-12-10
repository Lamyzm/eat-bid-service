---
id: ACCOUNTS-AND-SECRETS
status: active
canonical_for: external-account-and-secret-ownership-ledger
last_reviewed: 2026-12-10
review_trigger: new-external-account-secret-rotation-or-owner-change
---

# 외부 계정과 비밀 장부 — 어디 있고 누가 갱신하나

운영이 기대는 외부 계정과 비밀을 한 장에 모은다. **값은 절대 적지 않는다.** 이 장부는 위치·담당·갱신 경로만 적는다.
비밀값의 진실 원천은 Infisical이고([`infisical.md`](infisical.md)), 클러스터 Secret의 이름과 key는
`infra/product/secret-contract.md`가 권위다. 여기서는 그 둘을 계정 단위로 묶고, 사람만 아는 칸(소유 계정, 2단계 인증,
복구 코드 위치)을 채울 자리를 둔다.

"확인 필요" 칸은 저장소에서 알 수 없는 사실이다. 사장님이 직접 확인해 채운다. 복구 코드는 이 문서에 붙이지 않고
**어디에 보관했는지**(예: 비밀번호 관리자 항목 이름, 금고)만 적는다.

## 1. 외부 계정

| 계정 | 쓰는 곳 | 소유 로그인 | 2단계 인증 | 복구 코드 위치 | 갱신·만료 |
|---|---|---|---|---|---|
| 도메인 `eatbid.net` 등록 | 사이트 주소 전체 | 확인 필요 | 확인 필요 | 확인 필요 | 도메인 만료일 확인 필요(자동 갱신 여부 포함) |
| Cloudflare | DNS, 터널(`cloudflared`), R2 버킷 | 확인 필요 | 확인 필요 | 확인 필요 | API 토큰은 Infisical `prod:/platform/cloudflare` |
| GitHub `Lamyzm/eat-bid-service` | 코드, CI, 릴리스 태그, GHCR 이미지 | 확인 필요 | 확인 필요 | 확인 필요 | 클러스터 이미지 당김 자격 `ghcr-pull`(수동 Secret) |
| Google Cloud OAuth client | 사이트 Google 로그인 | 확인 필요 | Google 계정의 2단계 | 확인 필요 | client secret 회전 시 `eatbid-auth` Secret 교체 |
| Chrome 웹 스토어 개발자 | 확장 배포(미등록 링크) | 확인 필요 | Google 계정의 2단계 | 확인 필요 | 절차는 `apps/extension/STORE.md` |
| Infisical | 모든 운영 비밀의 원천 | 확인 필요 | 확인 필요 | 확인 필요 | 클러스터 operator 자격은 `eatbid-infisical-operator`(수동 Secret) |
| 텔레그램 봇 | 감시 경보 | 봇을 만든 텔레그램 계정 확인 필요 | 확인 필요 | 확인 필요 | 토큰은 Infisical `prod:/runtime/alerting` |
| Better Stack | 클러스터 밖 심장박동(감시가 멈추면 울림) | 확인 필요 | 확인 필요 | 확인 필요 | 핑 주소는 Infisical `prod:/runtime/alerting`의 `HEARTBEAT_URL` |
| Tailscale | 운영 호스트·VM 원격 접속 | 확인 필요 | 확인 필요 | 확인 필요 | 기기 키 만료 설정 확인 필요 |
| 운영 호스트 Windows 계정 | VM을 품은 PC | 확인 필요 | 해당 없음 | 확인 필요 | Windows Update 재시작은 [`incident-runbook.md`](incident-runbook.md) §2.1 |

## 2. 운영 클러스터의 비밀

Infisical에서 operator가 당겨 오는 것은 Infisical을 고치고 기다리면 된다(회전 시 Secret이 갱신된다). Infisical 밖에서
손으로 넣은 것(수동 Secret)은 바꾼 뒤 `Export-EatbidManualSecrets.ps1`을 다시 돌려 Infisical의 복구 사본을 맞춘다
([`k3s-hyperv-vm.md`](k3s-hyperv-vm.md) §3).

| 클러스터 Secret | 원천 | 쓰는 곳 | 새면 할 수 있는 일 | 갱신하는 사람 |
|---|---|---|---|---|
| `eatbid-postgres-bootstrap` | Infisical `prod:/runtime/postgres` | postgres 초기화, 역할 provisioning | DB 전체 | 사장님(DB 운영) |
| `eatbid-database-migrator` | Infisical `prod:/runtime/migrator` | 마이그레이션 Job, 매시 백업 | 스키마 소유자 권한 | 사장님 |
| `eatbid-database-api` | Infisical `prod:/runtime/server` | server | `app` 읽기·쓰기, 업무 사실 읽기 | 사장님 |
| `eatbid-database-dataplane` | Infisical `prod:/runtime/dataplane` | 수집 workflow | `ingest`·`core` 쓰기 | 사장님 |
| `eatbid-r2` | Infisical `prod:/runtime/dataplane/r2` | 수집, 백업 | raw 원본과 DB 덤프 읽기·쓰기 | 사장님(Cloudflare 계정) |
| `eatbid-cache-revalidate` | Infisical `prod:/runtime/web`·`/runtime/dataplane` 두 곳 | web, dataplane | 캐시 비우기뿐 | 사장님(두 경로 함께) |
| `eatbid-alerting` | Infisical `prod:/runtime/alerting` | 감시 CronWorkflow | 경보 방에 글쓰기, 심장박동 위조 | 사장님 |
| `eatbid-observability` | Infisical `prod:/runtime/observability` | Grafana·OpenObserve | 내부 화면 열람 | 사장님 |
| `eatbid-auth` | 수동 Secret(복구 사본 Infisical `prod:/platform/kubernetes`) | server | 세션 위조(`BETTER_AUTH_SECRET`), OAuth client 사칭 | 사장님(Google Cloud 계정) |
| `cloudflared-creds` | 수동 Secret(복구 사본 같은 곳) | 터널 | 우리 도메인으로 트래픽 받기 | 사장님(Cloudflare 계정) |
| `ghcr-pull` | 수동 Secret(복구 사본 같은 곳) | 이미지 당김 | 비공개 이미지 읽기 | 사장님(GitHub 계정) |
| `eatbid-infisical-operator` | 수동 Secret(Infisical machine identity) | Infisical operator | Infisical `prod` 읽기 — 사실상 전부 | 사장님(Infisical 계정) |
| `argocd/repo-eatbid` | 수동 Secret | Argo CD | 저장소 읽기 | 사장님(GitHub 계정) |

## 3. 유출이 의심될 때

1. 위 표의 "새면 할 수 있는 일"로 급한 순서를 정한다. `eatbid-infisical-operator`·`eatbid-postgres-bootstrap`·
   `eatbid-auth`가 가장 넓다.
2. 원천에서 새 값을 만들고(Infisical 또는 외부 계정 화면), 클러스터 Secret이 갱신됐는지 본다. 수동 Secret이면 복구
   사본도 맞춘다.
3. 개인정보가 닿았을 수 있으면 [`incident-runbook.md`](incident-runbook.md) §6의 72시간 절차를 함께 시작한다.

## 4. 이 장부를 고칠 때

- 새 외부 계정이나 새 클러스터 Secret을 들이는 변경은 같은 PR에서 이 표에 줄을 더한다.
- "확인 필요" 칸을 채우면 `last_reviewed`를 그날로 바꾼다. 값, 복구 코드, 비밀번호 힌트는 적지 않는다.
