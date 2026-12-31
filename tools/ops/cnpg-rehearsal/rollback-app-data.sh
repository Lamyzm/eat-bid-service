#!/usr/bin/env bash
# 전환 뒤 되돌릴 때, 새 DB(CNPG)에 쌓인 사용자 작성 상태(app)를 옛 DB로 옮긴다. app 밖의 표는 수집·재처리가 소스에서
# 다시 채운다(ADR 0085 계획 §7). 데이터는 클러스터 안 Job이 네트워크로 직접 흘린다 — kubectl exec -i·cp는 큰 입력을
# 조용히 깨뜨린다(2026-10-10 운영 실측). 옛 DB의 대상 스키마 표를 비운 뒤 데이터만 넣으므로 같은 시각의 옛 쓰기는 사라진다.
# 전제: 옛 Deployment가 1이고 Service postgres-legacy가 그것을 가리킨다. 접속 이름 postgres는 아직 바꾸지 않았다.
# 쓰는 법: rollback-app-data.sh [스키마 ...]   (기본 app)
set -euo pipefail
CTX=${CTX:-k3d-cnpg-rehearsal}
K() { kubectl --context "$CTX" -n eatbid "$@"; }
schemas=${*:-app}
image=${PSQL_IMAGE:-postgres@sha256:721873c34ceb9f8d8fc265984940dc982404c105f19ad51be9fdc5970a6080ea}
nflags=""; for s in $schemas; do nflags="$nflags -n $s"; done
K delete job eatbid-rollback-app --ignore-not-found >/dev/null
K apply -f - >/dev/null <<YAML
apiVersion: batch/v1
kind: Job
metadata: { name: eatbid-rollback-app, namespace: eatbid }
spec:
  backoffLimit: 0
  activeDeadlineSeconds: 1800
  ttlSecondsAfterFinished: 86400
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: copy
          image: ${image}
          command: [sh, -ec]
          args:
            - |
              export PGUSER="\$BOOT_USER" PGPASSWORD="\$BOOT_PASSWORD" PGDATABASE=eatbid
              # 옛 DB 쪽: 대상 스키마의 표를 한 transaction에서 비우고 채운다. 실패하면 비운 것도 되감긴다.
              tables=\$(psql -h postgres-legacy -X -At -c "select string_agg(format('%I.%I', schemaname, tablename), ', ') from pg_tables where schemaname = any(string_to_array('${schemas}', ' '))")
              echo "비울 표: \$tables"
              { echo "begin; set session_replication_role = replica; truncate \$tables;";
                pg_dump -h eatbid-pg-rw --data-only ${nflags} --no-owner --no-privileges;
                echo "commit;"; } | psql -h postgres-legacy -X -v ON_ERROR_STOP=1 -q
              for s in ${schemas}; do
                psql -h eatbid-pg-rw -X -At -c "select '\$s', count(*) from pg_tables where schemaname = '\$s'"
              done
              echo done
          env:
            - { name: BOOT_USER, valueFrom: { secretKeyRef: { name: eatbid-postgres-bootstrap, key: POSTGRES_USER } } }
            - { name: BOOT_PASSWORD, valueFrom: { secretKeyRef: { name: eatbid-postgres-bootstrap, key: POSTGRES_PASSWORD } } }
YAML
deadline=$(( $(date +%s) + 1800 ))
until c=$(K get job eatbid-rollback-app -o jsonpath='{.status.conditions[*].type}' 2>/dev/null) && [[ $c == *Complete* || $c == *Failed* ]]; do
  [ "$(date +%s)" -lt "$deadline" ] || break; sleep 3
done
K logs job/eatbid-rollback-app | tail -5
[[ ${c:-} == *Complete* ]]
