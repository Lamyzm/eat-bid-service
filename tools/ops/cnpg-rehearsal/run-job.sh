#!/usr/bin/env bash
# 렌더한 overlay에서 Job 하나만 골라 다시 실행하고 끝날 때까지 기다린다. Argo CD의 hook(삭제 뒤 재생성)과 같은 동작이다.
# 쓰는 법: run-job.sh <overlay 폴더> <job 이름>
set -euo pipefail
CTX=${CTX:-k3d-cnpg-rehearsal}
[ "$CTX" != "eatbid-prod" ] || exit 1
overlay=$1 job=$2
K() { kubectl --context "$CTX" -n eatbid "$@"; }
tmp=$(mktemp)
kubectl kustomize "$overlay" >"$tmp"
python - "$tmp" "$job" <<'PY' >"$tmp.job"
import sys, yaml
docs = yaml.safe_load_all(open(sys.argv[1], encoding="utf-8"))
sys.stdout.reconfigure(encoding="utf-8")
print(yaml.safe_dump_all([d for d in docs if d and d["kind"] == "Job" and d["metadata"]["name"] == sys.argv[2]], allow_unicode=True))
PY
K delete job "$job" --ignore-not-found >/dev/null
K apply -f "$tmp.job" >/dev/null
rm -f "$tmp" "$tmp.job"
deadline=$(( $(date +%s) + ${TIMEOUT:-600} ))
until c=$(K get job "$job" -o jsonpath='{.status.conditions[*].type}' 2>/dev/null) && [[ $c == *Complete* || $c == *Failed* ]]; do
  [ "$(date +%s)" -lt "$deadline" ] || { echo "$job: 시한 초과" >&2; exit 1; }
  sleep 2
done
echo "$job: $c"
[[ $c == *Complete* ]] || { K logs "job/$job" | tail -20; exit 1; }
