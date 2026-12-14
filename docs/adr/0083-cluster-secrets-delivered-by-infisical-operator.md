# 0083 — 클러스터 Secret은 Infisical Kubernetes Operator 하나가 전달하고, 사람이 넣는 것은 그 열쇠뿐이다

- Status: Accepted
- Date: 2026-12-08
- Supersedes: [ADR 0022](0022-infisical-secret-value-authority.md)의 Kubernetes 전달 결정("Kubernetes Auth와
  External Secrets Operator", "Infisical Operator 병존 금지")과 SOPS·Sealed Secrets 기각 이유 중 전달기 부분.
  Infisical이 값의 단일 권위라는 0022의 중심 결정과 로컬·CI 전달은 그대로다.
- 관련 작업: #348

## Context

ADR 0022는 Kubernetes 전달기로 External Secrets Operator(ESO)를 골랐다. 실제 운영은 다른 길로 갔다.
2026-09 클러스터 부트스트랩(EAT-50·127)이 Infisical Kubernetes Operator(`secrets-operator` chart 0.11.8)를
설치했고, 2026-12-08 운영에는 InfisicalSecret 여덟 개가 59일째 돌고 있다. 0022의 결정은 한 번도 실행되지
않았고 문서와 클러스터가 서로 다른 말을 한다.

그 옆에 사람이 kubectl로 넣은 Secret이 다섯과 패치 하나가 남아 있었다.

| Secret | 왜 손으로 넣었나 | 실제로 필요한가 |
|---|---|---|
| `argocd/repo-eatbid` | Argo CD가 private 저장소를 읽는 자격(PAT) | 아니다. 저장소가 public이다(2026-12-08 `gh repo view`) |
| `eatbid/ghcr-pull` | "Infisical operator보다 먼저 필요하다"(부트스트랩 주석) | 이미지 넷은 private라 필요하다. 하지만 operator 이미지는 Docker Hub 공개라 순서 문제가 없다 |
| `eatbid/cloudflared-creds` | 터널 JSON 파일 | operator가 만들 수 있다 |
| `eatbid/eatbid-auth` | Google OAuth·Better Auth 비밀. 옮기는 일이 "후속"으로 남았다 | operator가 만들 수 있다 |
| `eatbid/eatbid-infisical-operator` | operator 자신의 Universal Auth 열쇠 | 닭과 달걀이라 사람이 넣는다 |
| default ServiceAccount의 `imagePullSecrets` 패치 | 옛 클러스터의 미기록 자산 | `infra/base/serviceaccount.yaml`이 이미 선언한다 |

이 넷은 클러스터 안에만 있어서, 새 클러스터마다 옛 클러스터나 Infisical에 올려 둔 base64 manifest 사본
(`K8S_SECRET_*`)에서 복사했다. 값을 회전하면 사본도 손으로 다시 올려야 했고, 사본과 클러스터 중 어느 쪽이
최신인지 아무도 보장하지 않았다.

## 후보 비교

| 기준 | Infisical Kubernetes Operator | ESO + Infisical provider | Sealed Secrets / SOPS |
|---|---|---|---|
| 값의 권위 | Infisical 하나 | Infisical 하나 | Git의 암호문이 두 번째 사본이 된다. 회전마다 다시 봉인해 커밋한다 |
| 지금 운영 | 8개가 돌고 있다 | 설치부터 해야 하고 전환 중 두 writer가 같은 Secret을 다툰다 | 설치부터 |
| 키 고르기·조립 | `template.data`(Go template + Sprig), `includeAllSecrets: false`로 키를 명시. `secretType`으로 dockerconfigjson | `spec.data`의 `remoteRef`로 키 명시, `target.template`로 조립 | 파일 그대로 |
| 남는 bootstrap 비밀 | Universal Auth client id/secret 한 Secret | 같다. Universal Auth도 Kubernetes Secret에 둔다 | controller 개인키(또는 age 키). 잃으면 Git의 암호문을 못 연다 |
| 비밀 없는 인증(Kubernetes Auth) | 지원. 단 Infisical이 클러스터 API의 TokenReview를 불러야 한다 | 같다 | 해당 없음 |
| 범위 | 한 공급자 전용 | 공급자 여럿 | 공급자 없음 |

Kubernetes Auth는 두 전달기 모두 지원하지만 우리에게는 열려 있지 않다. Infisical Cloud가 클러스터 API 서버의
TokenReview를 직접 불러야 하는데, 운영 k3s는 가정용 호스트의 Hyper-V NAT 뒤에 있다. 클러스터 안에서 대신
검토하는 Gateway는 유료(Enterprise) 기능이다. 그러니 어느 전달기를 골라도 Universal Auth 열쇠 하나는 사람이 넣는다.

출처:
- Infisical Operator `InfisicalSecret` CRD(템플릿, `secretType`, 라벨 전파): https://infisical.com/docs/integrations/platforms/kubernetes/infisical-secret-crd
- Infisical Kubernetes Auth(TokenReview, Gateway 유료): https://infisical.com/docs/documentation/platform/identities/kubernetes-auth
- ESO Infisical provider(인증 방식, Universal Auth 자격을 Kubernetes Secret에 둠): https://external-secrets.io/latest/provider/infisical/
- operator v0.11.8 reconciler(같은 이름의 Secret을 넘겨받아 data를 통째로 바꾸고, 템플릿 실패 시 쓰지 않음):
  https://github.com/Infisical/kubernetes-operator/blob/infisical-k8-operator/v0.11.8/internal/services/infisicalsecret/reconciler.go

## Decision

1. **전달기는 Infisical Kubernetes Operator 하나다.** ESO로 옮기지 않는다. 두 전달기를 병존시키지 않는다는
   0022의 원칙은 유지하되, 남기는 쪽을 실제로 돌고 있는 operator로 바꾼다. 두 번째 Secret writer(Sealed
   Secrets, SOPS, ESO, 사람의 kubectl)를 두지 않는다.
2. **워크로드가 참조하는 Secret은 전부 InfisicalSecret이 만든다.** `ghcr-pull`(`/runtime/ghcr`),
   `cloudflared-creds`(`/runtime/cloudflared`), `eatbid-auth`(`/runtime/auth`)를 `infra/base/secrets.yaml`에
   선언한다. 렌더된 manifest가 참조하는 Secret 중 InfisicalSecret이 만들지 않는 것은 `infra/tests`가 거부한다.
   예외 목록은 없다.
3. **새로 선언하는 InfisicalSecret은 키를 템플릿으로 명시하고, 키가 비면 실패한다.** `includeAllSecrets: false`와
   키마다 `{{ if empty .KEY.Value }}{{ fail "..." }}{{ end }}`를 둔다. operator는 키가 없으면 빈 문자열로
   렌더해 운영 Secret을 덮어쓰기 때문에, 실패가 조용한 덮어쓰기보다 낫다. Helm의 `required`는 Sprig에 없어
   operator에서 파싱조차 안 된다. 기존 여덟 개는 경로 전체를 받는 지금 형태로 두며, 고칠 일이 생길 때 같은
   형태로 옮긴다.
4. **사람이 넣는 Secret은 `eatbid/eatbid-infisical-operator` 하나다.** 값은 Infisical `<env>:/platform/kubernetes`의
   `INFISICAL_CLIENT_ID`·`INFISICAL_CLIENT_SECRET`이 권위다. `Bootstrap-EatbidCluster.ps1`이 실행하는 사람의
   Infisical 로그인으로 읽어 stdin manifest로 넣는다(명령 인자로 넘기지 않는다). identity는 환경마다 따로 두고
   그 환경의 `/runtime/**` 읽기만 갖는다. Kubernetes Auth는 클러스터 API가 Infisical에서 닿거나 Gateway를 쓸
   수 있을 때 다시 본다.
5. **Argo CD 저장소 자격을 두지 않는다.** 저장소가 public이라 필요 없고, 쓰지 않는 PAT를 클러스터에 두는 것은
   노출면일 뿐이다. 저장소가 private로 바뀌면 그때 GitHub App 자격을 InfisicalSecret으로 선언하는 ADR을 쓴다.
   operator가 `argocd` namespace에 쓰도록 범위를 넓히지 않는다 — 그 namespace의 Secret은 클러스터 등록과 저장소
   자격이라 쓰기 권한이 곧 배포 권한이다.
6. **`K8S_SECRET_*` 복구 사본과 그것을 만들던 `Export-EatbidManualSecrets.ps1`을 없앤다.** 복구는 Infisical 원본에서
   operator가 다시 만드는 것으로 충분하다.
7. **빈 클러스터 순서는 부트스트랩 스크립트가 소유한다.** Argo CD → operator 열쇠 → operator 첫 sync·Healthy →
   InfisicalSecret 선언 적용과 **만들어질 Secret 전부의 생성 대기** → 관측 Application → postgres → eatbid
   Application(자동 sync 없이). Argo는 InfisicalSecret이 Secret을 다 만들었는지 모르므로(사용자 정의 자원의
   health가 없다) sync-wave만으로는 migration Job이 `ghcr-pull`·migrator Secret보다 먼저 뜰 수 있다.

## Consequences

- 새 클러스터·재해 복구에서 사람이 하는 일은 Infisical 로그인과 스크립트 실행이다. 복사할 옛 클러스터가 필요 없다.
- 회전은 Infisical 값 하나를 바꾸면 60초 안에 클러스터 Secret이 따라간다. 실행 중인 파드는 환경변수를 다시 읽지
  않으므로 server는 재시작해야 새 값을 쓴다. `ghcr-pull`은 다음 이미지 pull부터, cloudflared는 재시작 뒤에 쓴다.
- Infisical이나 operator가 멈추면 기존 Secret은 그대로 남고(Orphan) 새 동기화만 멈춘다. 0022의 결과와 같다.
- 전환하는 날 operator가 같은 이름의 Secret을 넘겨받는다. 그 전에 Infisical에 넣은 값이 지금 값과 같은지
  `infra/vm/Test-EatbidSecretHandover.ps1`로 확인한다(값을 찍지 않고 probe Secret과 비교). `eatbid-auth`에만 있던
  `BETTER_AUTH_URL` 키는 넘겨받으면 사라진다. server는 이 값을 manifest의 환경변수로 받으므로 영향이 없다.
- [ADR 0081](0081-merge-is-release-without-migrations.md) 이후 병합은 곧 운영 배포다. 이 변경은 Infisical 값과 대조가
  끝나기 전에 병합하지 않는다.
- `managedSecretReference`(단수)는 operator가 폐지 예정으로 표시했다. 열한 개를 같은 형태로 두고, 옮길 때 한 번에
  `managedKubeSecretReferences`로 바꾼다.

## Rejected alternatives

- **ESO로 이전**: 얻는 것(공급자 여럿, 넓은 생태계)이 지금 필요 없다. bootstrap 비밀은 그대로 하나 남고, 돌고 있는
  여덟 개를 옮기는 동안 두 writer가 같은 Secret을 다투는 위험만 생긴다.
- **Sealed Secrets/SOPS**: Git의 암호문이 Infisical과 함께 두 번째 값의 사본이 된다(0022가 거부한 이중 권위).
  controller 개인키가 새로운 bootstrap 비밀이 된다.
- **operator 범위를 `argocd` namespace로 넓혀 저장소 자격을 만든다**: 저장소가 public이라 만들 것이 없고, 그 권한은
  클러스터 등록 Secret까지 쓸 수 있게 한다.
- **`eatbid-auth`를 `/runtime/server`에 함께 둔다**: `eatbid-database-api`가 그 경로 전체를 받으므로 Google 비밀이
  DB 자격 Secret에도 실린다. 전용 경로가 소비자와 회전 단위를 맞춘다.
