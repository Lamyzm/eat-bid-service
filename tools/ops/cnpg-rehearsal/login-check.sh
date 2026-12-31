#!/usr/bin/env bash
# 앱이 실제로 쓰는 Secret으로 `postgres:5432`에 로그인되는지 본다. 비밀번호는 클러스터 밖으로 나오지 않는다 — Job 파드가
# Secret을 env로 받아 psql로 접속하고 current_user만 찍는다. 운영 전환에서도 같은 Job을 쓴다(읽기 질의뿐).
set -euo pipefail
CTX=${CTX:-k3d-cnpg-rehearsal}
K() { kubectl --context "$CTX" -n eatbid "$@"; }
image=${PSQL_IMAGE:-postgres@sha256:721873c34ceb9f8d8fc265984940dc982404c105f19ad51be9fdc5970a6080ea}
K delete job eatbid-login-check --ignore-not-found >/dev/null
K apply -f - >/dev/null <<YAML
apiVersion: batch/v1
kind: Job
metadata: { name: eatbid-login-check, namespace: eatbid }
spec:
  backoffLimit: 0
  activeDeadlineSeconds: 120
  ttlSecondsAfterFinished: 600
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: check
          image: ${image}
          command: [sh, -ec]
          args:
            - |
              q="select current_user || ' ' || coalesce(host(inet_server_addr()), 'socket')"
              psql "\$MIGRATOR_URL" -X -At -c "\$q"
              psql "\$API_URL" -X -At -c "\$q"
              psql "\$DATAPLANE_URL" -X -At -c "\$q"
              PGPASSWORD="\$BOOT_PASSWORD" psql -h postgres -U "\$BOOT_USER" -d eatbid -X -At -c "\$q"
              PGPASSWORD="\$GRAFANA_PASSWORD" psql -h postgres -U eatbid_grafana -d eatbid -X -At -c "\$q"
          env:
            - { name: MIGRATOR_URL, valueFrom: { secretKeyRef: { name: eatbid-database-migrator, key: DATABASE_URL } } }
            - { name: API_URL, valueFrom: { secretKeyRef: { name: eatbid-database-api, key: DATABASE_URL } } }
            - { name: DATAPLANE_URL, valueFrom: { secretKeyRef: { name: eatbid-database-dataplane, key: DATABASE_URL } } }
            - { name: BOOT_USER, valueFrom: { secretKeyRef: { name: eatbid-postgres-bootstrap, key: POSTGRES_USER } } }
            - { name: BOOT_PASSWORD, valueFrom: { secretKeyRef: { name: eatbid-postgres-bootstrap, key: POSTGRES_PASSWORD } } }
            - { name: GRAFANA_PASSWORD, valueFrom: { secretKeyRef: { name: eatbid-observability, key: GRAFANA_DB_PASSWORD } } }
YAML
deadline=$(( $(date +%s) + 120 ))
until c=$(K get job eatbid-login-check -o jsonpath='{.status.conditions[*].type}' 2>/dev/null) && [[ $c == *Complete* || $c == *Failed* ]]; do
  [ "$(date +%s)" -lt "$deadline" ] || break
  sleep 2
done
K logs job/eatbid-login-check
[[ ${c:-} == *Complete* ]] || { echo "로그인 확인 실패" >&2; exit 1; }
