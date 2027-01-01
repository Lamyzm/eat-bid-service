#!/bin/sh
# 책임: `app` 5분 사본(eatbid-db-app-copy)을 되살린 DB에 덮고, 대응표의 외부 식별자로 `core` ID를 확인하거나 다시 연결한다(#1619).
# 연결 정보는 libpq 환경 변수(PGHOST·PGUSER·PGPASSWORD·PGDATABASE)로 받는다. superuser여야 한다. 절차는
# docs/operations/backup-and-restore.md §4.4가 소유한다.
#
# 사용:
#   sh app-copy-restore.sh load <사본.tar>   # `app` 전체를 사본으로 바꾸고 연결을 확인한다
#   sh app-copy-restore.sh link <사본.tar>   # `app`은 그대로 두고 다시 연결만 한다(빠진 공고를 다시 수집한 뒤)
# 연결하지 못한 행은 지우지 않으며 목록을 `<사본.tar>.unresolved.csv`로 낸다.
set -eu

usage() {
  echo "사용: $0 load|link <사본.tar>" >&2
  exit 64
}
[ "$#" -eq 2 ] || usage
mode=$1
case "$mode" in load | link) ;; *) usage ;; esac

bundle=$(cd "$(dirname "$2")" && pwd)/$(basename "$2")
scripts=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
tar -C "$work" -xf "$bundle"
cd "$work"

# 한 파일로 만든 뒤에 흘려보낸다. 파이프로 이으면 pg_restore가 중간에 죽어도 psql이 받은 만큼을 commit한다.
cat "$scripts/app-copy-prepare.sql" > restore.sql
# FK trigger를 거래 끝까지 끈다. 전체 백업에 없는 code를 가리키는 행도 남아야 목록으로 낼 수 있고, 같은 거래에서 넣거나
# 고친 행을 다시 고치면 PostgreSQL이 바뀌지 않은 FK까지 다시 검사해 그 행에서 멈춘다.
echo "set session_replication_role = replica;" >> restore.sql
if [ "$mode" = load ]; then
  pg_restore --data-only --no-owner --no-privileges --file=data.sql app.dump
  {
    echo "do \$\$ begin execute (select 'truncate ' || string_agg(format('%I.%I', schemaname, tablename), ', ')"
    echo "  from pg_tables where schemaname = 'app'); end \$\$;"
    # sequence 이동은 거래가 되돌아가도 남는다. 지금 값보다 뒤로 옮기지 않아야 실패한 실행이 남은 행과 번호를 겹치지 않는다.
    sed -E "s/^SELECT pg_catalog\.setval\(('[^']*'), ([0-9]+), (true|false)\);/SELECT pg_catalog.setval(\1, greatest(\2, coalesce(pg_catalog.pg_sequence_last_value(\1), 1)), true);/" data.sql
  } >> restore.sql
fi
cat "$scripts/app-copy-link.sql" >> restore.sql

psql --no-psqlrc --quiet --output=/dev/null --set=ON_ERROR_STOP=1 --single-transaction --file=restore.sql

cp unresolved.csv "$bundle.unresolved.csv"
echo "연결하지 못한 참조 $(($(wc -l < unresolved.csv) - 1))건: $bundle.unresolved.csv"
