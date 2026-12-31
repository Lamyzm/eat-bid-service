#!/usr/bin/env bash
# 리허설 클러스터에 infra/platform의 cert-manager·cloudnative-pg·plugin-barman-cloud를 Application 파일에 적힌
# 그대로(chart·버전·values) helm으로 설치한다. 리허설에는 Argo CD가 없지만 운영과 같은 것을 깔아야 이 검증이
# 운영에 대한 검증이 된다. 그래서 값을 여기 다시 적지 않고 Application 파일에서 읽는다.
set -euo pipefail
CTX=${CTX:-k3d-cnpg-rehearsal}
ROOT=$(git rev-parse --show-toplevel)
[ "$CTX" != "eatbid-prod" ] || { echo "운영 context에는 설치하지 않는다" >&2; exit 1; }

install_app() {
  local file=$1 values meta repo chart version ns
  values=$(mktemp)
  # Windows python은 줄 끝에 CR을 붙인다. namespace 이름에 섞이면 API가 거부하므로 지운다.
  meta=$(python - "$file" "$values" <<'PY'
import sys, yaml, json
app = yaml.safe_load(open(sys.argv[1], encoding="utf-8"))
src = app["spec"]["source"]
json.dump(src.get("helm", {}).get("valuesObject", {}), open(sys.argv[2], "w"))
print(src["repoURL"], src["chart"], src["targetRevision"], app["spec"]["destination"]["namespace"])
PY
)
  read -r repo chart version ns <<<"${meta//$'\r'/}"
  echo "== $chart $version → $ns"
  helm --kube-context "$CTX" upgrade --install "$chart" "$chart" --repo "$repo" --version "$version" \
    --namespace "$ns" --create-namespace -f "$values" --wait --timeout 10m
  rm -f "$values"
}

install_app "$ROOT/infra/platform/cert-manager.application.yaml"
install_app "$ROOT/infra/platform/cloudnative-pg.application.yaml"
install_app "$ROOT/infra/platform/plugin-barman-cloud.application.yaml"
kubectl --context "$CTX" -n cnpg-system get deploy
