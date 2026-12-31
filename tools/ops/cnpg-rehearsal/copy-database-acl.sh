#!/usr/bin/env bash
# 원본 database의 권한(datacl)을 새 CNPG database에 그대로 옮기고 정렬된 목록으로 대조한다.
# CNPG import는 database 단위 GRANT를 옮기지 않는다(2026-12-09 리허설). provisioning Job이 CONNECT·TEMPORARY는
# 다시 세우지만 eatbid_migrator의 CREATE는 사람 단계(secret-contract.md)라 빠지고, 그러면 migration이
# `CREATE SCHEMA IF NOT EXISTS drizzle`에서 멈춘다(2026-10-10 이전 때 12분 503). 방식은 infra/vm/Migrate-EatbidPostgres.ps1과 같다.
# 옛 DB는 읽기만 하고, 새 DB에는 GRANT/REVOKE만 한다.
set -euo pipefail
CTX=${CTX:-k3d-cnpg-rehearsal}
NS=${NS:-eatbid}
DB=${DB:-eatbid}
K() { kubectl --context "$CTX" -n "$NS" "$@"; }
primary=$(K get cluster eatbid-pg -o jsonpath='{.status.currentPrimary}')
old() { K exec deploy/postgres -- psql -h 127.0.0.1 -U eatbid -d "$DB" -X -At "$@"; }
new() { K exec "$primary" -c postgres -- psql -U postgres -d "$DB" -X -At -v ON_ERROR_STOP=1 "$@"; }

stmts=$(old -c "select string_agg(stmt, ' ' order by ord) from (
  select 0 as ord, format('REVOKE ALL ON DATABASE %I FROM PUBLIC;', d.datname) as stmt from pg_database d where d.datname = current_database() and d.datacl is not null
  union all
  select 1, format('GRANT %s ON DATABASE %I TO %s;', a.privilege_type, d.datname, case when a.grantee = 0 then 'PUBLIC' else quote_ident(pg_get_userbyid(a.grantee)) end)
  from pg_database d cross join lateral aclexplode(d.datacl) a where d.datname = current_database() and a.grantee <> d.datdba) s" | tr -d '\r')
[ -z "$stmts" ] || new -c "$stmts" >/dev/null
check="select coalesce(string_agg(x, ',' order by x), '') from (select format('%s:%s:%s', case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type, a.is_grantable) as x from pg_database d cross join lateral aclexplode(d.datacl) a where d.datname = current_database() and a.grantee <> d.datdba) s"
src=$(old -c "$check" | tr -d '\r'); dst=$(new -c "$check" | tr -d '\r')
[ "$src" = "$dst" ] || { echo "database 권한이 다르다: 원본=$src 새것=$dst" >&2; exit 1; }
echo "database 권한 일치: $dst"
