#!/usr/bin/env bash
# import가 끝난 뒤 옛 DB(deploy/postgres)와 새 DB(CNPG primary)를 대조한다. 읽기만 한다.
# 리허설과 운영 전환이 같은 스크립트를 쓴다. 운영에서는 CTX=eatbid-prod로 부르며 쓰기 질의는 없다.
#
# 대조 항목: 표별 정확한 행 수, 역할 속성과 멤버십, database 소유자와 권한, 확장, 문자열 정렬, 설정.
# 비밀번호는 SCRAM 해시에 salt가 달라 해시로 대조할 수 없다. 앱 Secret으로 실제 로그인하는 것은 login-check.sh가 본다.
# 하나라도 다르면 exit 1. 전환 runbook은 이것이 통과해야 2단계(접속 전환)로 간다.
set -euo pipefail
CTX=${CTX:-k3d-cnpg-rehearsal}
NS=${NS:-eatbid}
DB=${DB:-eatbid}
OUT=${OUT:-$(mktemp -d)}
mkdir -p "$OUT"
K() { kubectl --context "$CTX" -n "$NS" "$@"; }

primary=$(K get cluster eatbid-pg -o jsonpath='{.status.currentPrimary}')
[ -n "$primary" ] || { echo "CNPG primary가 없다" >&2; exit 1; }
# 옛 DB는 database 소유자(=옛 superuser)로 TCP 접속, 새 DB는 파드 안 unix socket의 postgres superuser(peer)로 읽는다.
old() { K exec deploy/postgres -- psql -h 127.0.0.1 -U eatbid -d "$DB" -X -At -F '|' "$@"; }
new() { K exec "$primary" -c postgres -- psql -U postgres -d "$DB" -X -At -F '|' "$@"; }

fail=0
compare() {
  local label=$1 sql=$2
  old -c "$sql" | tr -d '\r' >"$OUT/old-$label.txt"
  new -c "$sql" | tr -d '\r' >"$OUT/new-$label.txt"
  if diff -u "$OUT/old-$label.txt" "$OUT/new-$label.txt" >"$OUT/diff-$label.txt"; then
    echo "일치  $label ($(wc -l <"$OUT/old-$label.txt")줄)"
  else
    echo "다름  $label"; head -20 "$OUT/diff-$label.txt"; fail=1
  fi
}

# 표 목록을 옛 DB에서 만들고 같은 count 질의를 양쪽에 던진다. 통계 추정이 아니라 정확한 count다.
counts_sql=$(old -c "select string_agg(format('select %L, count(*) from %I.%I', n.nspname || '.' || c.relname, n.nspname, c.relname), ' union all ' order by n.nspname, c.relname)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p') and n.nspname not in ('pg_catalog', 'information_schema') and not c.relispartition" | tr -d '\r')
compare rowcounts "$counts_sql order by 1"

# eatbid는 옛 superuser였다. 새 DB에서는 superuser·createdb·createrole·replication·bypassrls가 없는 것이 설계다(cluster.yaml).
compare roles "select rolname, rolcanlogin, rolinherit, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls from pg_roles where rolname like 'eatbid%' and rolname <> 'eatbid' order by 1"
compare database "select pg_get_userbyid(datdba), coalesce((select string_agg(x, ',' order by x) from (select format('%s:%s', case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type) as x from aclexplode(datacl) a) s), '') from pg_database where datname = current_database()"
compare schema-owners "select nspname, pg_get_userbyid(nspowner), coalesce(nspacl::text, '') from pg_namespace where nspname !~ '^pg_' and nspname <> 'information_schema' order by 1"
compare table-acl "select n.nspname || '.' || c.relname, pg_get_userbyid(c.relowner), coalesce(c.relacl, acldefault(case when c.relkind = 'S' then 's' else 'r' end::\"char\", c.relowner))::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname !~ '^pg_' and n.nspname <> 'information_schema' and c.relkind in ('r','p','v','m','S') and c.relname not like 'pg_stat_statements%' order by 1"
compare default-acl "select pg_get_userbyid(defaclrole), coalesce(defaclnamespace::regnamespace::text, ''), defaclobjtype, defaclacl::text from pg_default_acl order by 1, 2, 3"
# pg_stat_statements는 새 DB에 operator가 만든다(느린 질의 기록, ADR 0082). 옛 DB에는 아직 없을 수 있다.
compare extensions "select extname, extversion from pg_extension where extname <> 'pg_stat_statements' order by 1"
compare sequences "select schemaname || '.' || sequencename, coalesce(last_value, 0) from pg_sequences order by 1"
if old -c "select 1 from pg_namespace where nspname = 'rehearsal'" | grep -q 1; then
  compare collation-order "select string_agg(w, ' | ' order by w) from rehearsal.words"
fi

echo "-- 새 DB에서만 보는 것"
new -c "select 'eatbid superuser=' || rolsuper || ' member_of=' || coalesce((select string_agg(b.rolname, ',') from pg_auth_members m join pg_roles b on b.oid = m.roleid where m.member = r.oid), '') from pg_roles r where rolname = 'eatbid'"
new -c "select name || '=' || setting from pg_settings where name in ('shared_buffers','effective_cache_size','work_mem','maintenance_work_mem','shared_preload_libraries','archive_mode','archive_timeout','data_checksums','lc_collate','lc_ctype','server_version') order by 1"
new -c "select 'analyzed tables=' || count(*) filter (where last_analyze is not null or last_autoanalyze is not null) || '/' || count(*) from pg_stat_user_tables"
K exec "$primary" -c postgres -- sh -c 'df -h /dev/shm | tail -1'
echo "결과 폴더: $OUT"
exit $fail
