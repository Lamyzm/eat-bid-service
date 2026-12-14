#!/usr/bin/env bash
# 운영 전환 전에 R2가 Barman Cloud Plugin의 WAL 업로드·내려받기를 실제로 받는지 이 PC에서 확인한다(ADR 0085 계획 §2,
# plugin-barman-cloud #411의 checksum 헤더 문제). 운영 클러스터·DB에는 닿지 않는다. 운영 sidecar와 같은 이미지·같은
# barman 명령을 쓰며, 가짜 WAL 한 조각(16MiB)을 `backup/postgres-cnpg-probe/<시각>/`에 올리고 받아 해시를 비교한다.
#
# 자격은 호출자가 env로 준다(값을 파일·화면에 남기지 않는다):
#   AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, R2_BUCKET
# 운영 R2로 돌릴 때(Infisical 로그인 필요, PowerShell):
#   infisical run --env=prod --path=/runtime/dataplane/r2 --projectId <docs/operations/infisical.md> --command \
#     "bash tools/ops/cnpg-rehearsal/r2-wal-probe.sh"   (스크립트가 R2_* 이름을 AWS_* 로 옮긴다)
#
# 결과: 두 갈래(checksum 우회 env 있음/없음)마다 올리기·받기·해시 일치를 찍는다. 우회 있음이 실패하면 전환을 멈추고
# ADR 0085를 다시 연다.
set -uo pipefail
IMAGE=${SIDECAR_IMAGE:-ghcr.io/cloudnative-pg/plugin-barman-cloud-sidecar:v0.16.0}
: "${AWS_ACCESS_KEY_ID:=${R2_ACCESS_KEY_ID:-}}"
: "${AWS_SECRET_ACCESS_KEY:=${R2_SECRET_ACCESS_KEY:-}}"
: "${AWS_ENDPOINT_URL_S3:=${R2_ENDPOINT_URL:-}}"
[ -n "$AWS_ACCESS_KEY_ID" ] && [ -n "$AWS_SECRET_ACCESS_KEY" ] && [ -n "$AWS_ENDPOINT_URL_S3" ] && [ -n "${R2_BUCKET:-}" ] \
  || { echo "자격 env가 없다(AWS_ACCESS_KEY_ID·AWS_SECRET_ACCESS_KEY·AWS_ENDPOINT_URL_S3·R2_BUCKET)" >&2; exit 64; }
export AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_ENDPOINT_URL_S3
NETWORK=${DOCKER_NETWORK:-bridge}
stamp=$(date -u +%Y%m%dT%H%M%SZ)
dest="s3://${R2_BUCKET}/backup/postgres-cnpg-probe/${stamp}"
work=$(mktemp -d)
wal=000000010000000000000001
head -c 16777216 /dev/urandom >"$work/$wal"
want=$(sha256sum "$work/$wal" | cut -d' ' -f1)

run() {
  # sidecar 이미지에는 셸이 없다. 명령을 entrypoint로 직접 부른다.
  MSYS_NO_PATHCONV=1 docker run --rm --network "$NETWORK" -v "$(cygpath -w "$work" 2>/dev/null || echo "$work"):/wal" \
    -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY -e AWS_ENDPOINT_URL_S3 -e AWS_DEFAULT_REGION=auto "$@"
}

fail=0
for mode in with-workaround without-workaround; do
  extra=()
  [ "$mode" = with-workaround ] && extra=(-e AWS_REQUEST_CHECKSUM_CALCULATION=when_required -e AWS_RESPONSE_CHECKSUM_VALIDATION=when_required)
  server="probe-${mode}"
  rm -f "$work/restored"
  if run "${extra[@]}" --entrypoint barman-cloud-wal-archive "$IMAGE" --cloud-provider aws-s3 --addressing-style path \
      --gzip "$dest" "$server" "/wal/$wal" >"$work/archive-$mode.log" 2>&1; then
    up=ok
  else
    up=fail
  fi
  if run "${extra[@]}" --entrypoint barman-cloud-wal-restore "$IMAGE" --cloud-provider aws-s3 --addressing-style path \
      "$dest" "$server" "$wal" /wal/restored >"$work/restore-$mode.log" 2>&1 && [ -f "$work/restored" ]; then
    got=$(sha256sum "$work/restored" | cut -d' ' -f1)
    [ "$got" = "$want" ] && down=ok || down=hash-mismatch
  else
    down=fail
  fi
  echo "$mode: 올리기=$up 받기=$down"
  if [ "$up$down" != okok ]; then
    tail -3 "$work/archive-$mode.log" "$work/restore-$mode.log" 2>/dev/null
    [ "$mode" = with-workaround ] && fail=1
  fi
done
echo "시험 객체: ${dest}/ (16MiB gzip 두 벌, 지워도 된다)"
rm -rf "$work"
exit $fail
