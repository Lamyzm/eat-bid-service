-- 책임: 사본 묶음의 대응표를 임시 표로 읽고, 되살린 DB가 사본을 받을 수 있는 schema인지 확인한다(app-copy-restore.sh).
create temp table bundle_journal (hash text, created_at bigint);
create temp table refs (kind text, table_name text, column_name text, is_array boolean);
create temp table referenced (kind text, id bigint);
create temp table map_auction_attempt (id bigint, source_system text, external_bid_id text);
create temp table map_supplier_party (id bigint, key_kind text, namespace text, code text);
create temp table map_code_value (id bigint, namespace text, code text);
create temp table map_raw_observation (id bigint, source text, content_sha256 text, fetched_at timestamptz);
\copy bundle_journal from 'journal.csv' with (format csv, header)
\copy refs from 'refs.csv' with (format csv, header)
\copy referenced from 'referenced.csv' with (format csv, header)
\copy map_auction_attempt from 'map_auction_attempt.csv' with (format csv, header)
\copy map_supplier_party from 'map_supplier_party.csv' with (format csv, header)
\copy map_code_value from 'map_code_value.csv' with (format csv, header)
\copy map_raw_observation from 'map_raw_observation.csv' with (format csv, header)

do $$
begin
  if exists (
    select 1 from bundle_journal b
    where not exists (select 1 from drizzle.__drizzle_migrations m where m.hash = b.hash)
  ) then
    raise exception '되살린 DB의 schema가 사본보다 앞선 판이다. migration을 먼저 적용한 뒤 다시 실행한다.';
  end if;
end $$;
