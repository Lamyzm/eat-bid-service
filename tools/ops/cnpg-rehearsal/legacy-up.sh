#!/usr/bin/env bash
# 리허설 클러스터에 "지금 운영"과 같은 상태를 세운다: 평범한 postgres Deployment + pgdata PVC + 매시 pg_dump
# CronWorkflow, 역할 다섯, 실제 Drizzle migration, provisioning Job. 순서와 역할 SQL은 argo-smoke(tools/agent-workflow/
# argo-smoke.mjs)와 같다. 값은 모두 리허설 전용이며 운영 값과 겹칠 수 없는 모양이다.
set -euo pipefail
CTX=${CTX:-k3d-cnpg-rehearsal}
[ "$CTX" != "eatbid-prod" ] || { echo "운영 context에는 쓰지 않는다" >&2; exit 1; }
HERE=$(cd "$(dirname "$0")" && pwd)
K() { kubectl --context "$CTX" "$@"; }
KN() { kubectl --context "$CTX" -n eatbid "$@"; }
ts() { date +%H:%M:%S; }

K create namespace eatbid --dry-run=client -o yaml | K apply -f -
K create namespace argocd --dry-run=client -o yaml | K apply -f -
helm --kube-context "$CTX" upgrade --install argo-workflows argo-workflows --repo https://argoproj.github.io/argo-helm \
  --version 1.0.23 -n eatbid --wait --timeout 300s \
  --set singleNamespace=true --set createAggregateRoles=false --set controller.clusterWorkflowTemplates.enabled=false \
  --set workflow.serviceAccount.create=false --set workflow.serviceAccount.name=eatbid-dataplane \
  --set workflow.rbac.create=true --set server.enabled=false --set crds.install=true --set artifactRepository.archiveLogs=false >/dev/null
K apply -f "$HERE/s3/s3.yaml" >/dev/null
k3d image import eatbid-migration:cnpg-rehearsal -c cnpg-rehearsal >/dev/null

secret() { local name=$1; shift; KN create secret generic "$name" "$@" --dry-run=client -o yaml | KN apply -f - >/dev/null; }
secret eatbid-postgres-bootstrap --from-literal=POSTGRES_USER=eatbid --from-literal=POSTGRES_PASSWORD=rehearsal-boot --from-literal=POSTGRES_DB=eatbid
# CNPG initdb 소유자 Secret(운영은 InfisicalSecret eatbid-pg-owner가 /runtime/postgres에서 만든다). 같은 비밀번호다.
KN create secret generic eatbid-pg-owner --type=kubernetes.io/basic-auth --from-literal=username=eatbid   --from-literal=password=rehearsal-boot --dry-run=client -o yaml | KN apply -f - >/dev/null
secret eatbid-database-migrator --from-literal=DATABASE_URL=postgresql://eatbid_migrator:rehearsal@postgres:5432/eatbid
secret eatbid-database-api --from-literal=DATABASE_URL=postgresql://eatbid_api:rehearsal@postgres:5432/eatbid
secret eatbid-database-dataplane --from-literal=DATABASE_URL=postgresql://eatbid_dataplane:rehearsal@postgres:5432/eatbid --from-literal=EATBID_CACHE_REVALIDATE_TOKEN=rehearsal
secret eatbid-cache-revalidate --from-literal=EATBID_CACHE_REVALIDATE_TOKEN=rehearsal
# R2 자리에 로컬 S3(SeaweedFS). endpoint를 Secret으로만 주는 운영 구성(ObjectStore에 endpointURL 없음)을 그대로 시험한다.
secret eatbid-r2 --from-literal=R2_ENDPOINT_URL=http://s3.s3.svc:9000 --from-literal=R2_BUCKET=eatbid-lake \
  --from-literal=R2_ACCESS_KEY_ID=rehearsal --from-literal=R2_SECRET_ACCESS_KEY=rehearsal-secret
secret eatbid-auth --from-literal=BETTER_AUTH_SECRET=rehearsal --from-literal=GOOGLE_CLIENT_ID=rehearsal --from-literal=GOOGLE_CLIENT_SECRET=rehearsal
secret eatbid-alerting --from-literal=TELEGRAM_BOT_TOKEN=rehearsal --from-literal=TELEGRAM_CHAT_ID=0 --from-literal=HEARTBEAT_URL=https://uptime.invalid/x
secret eatbid-observability --from-literal=GRAFANA_DB_PASSWORD=rehearsal

apply() { kubectl kustomize "$HERE/$1" | K apply -f - >/dev/null 2>&1 || true; }
echo "$(ts) apply legacy(1차)"; apply legacy
until KN exec deploy/postgres -- pg_isready -h 127.0.0.1 -U eatbid >/dev/null 2>&1; do sleep 3; done
echo "$(ts) roles"
KN exec deploy/postgres -- psql -h 127.0.0.1 -U eatbid -d eatbid -v ON_ERROR_STOP=1 -q -c "
  do \$\$ declare r text; begin foreach r in array array['eatbid_migrator','eatbid_api','eatbid_dataplane','eatbid_grafana'] loop
    if not exists (select 1 from pg_roles where rolname = r) then
      execute format('create role %I login password %L nosuperuser nocreatedb nocreaterole noinherit', r, case when r = 'eatbid_grafana' then 'rehearsal' else 'rehearsal' end);
    end if; end loop; end \$\$;
  grant create on database eatbid to eatbid_migrator;"
waitjob() {
  until c=$(KN get job "$1" -o jsonpath='{.status.conditions[*].type}' 2>/dev/null) && [[ $c == *Complete* || $c == *Failed* ]]; do sleep 3; done
  echo "$(ts) job $1: $c"; [[ $c == *Complete* ]] || { KN logs "job/$1" | tail -20; exit 1; }
}
KN delete job eatbid-migration eatbid-db-provisioning --ignore-not-found >/dev/null
echo "$(ts) apply legacy(2차: migration)"; apply legacy; waitjob eatbid-migration
KN delete job eatbid-db-provisioning --ignore-not-found >/dev/null
echo "$(ts) apply legacy(3차: provisioning)"; apply legacy; waitjob eatbid-db-provisioning
KN get deploy,svc,pvc
