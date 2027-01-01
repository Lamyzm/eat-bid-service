-- 책임: 사본의 내부 ID마다 되살린 DB의 ID를 외부 식별자로 찾아 `app`을 다시 잇고, 잇지 못한 참조를 목록으로 낸다
-- (app-copy-restore.sh). pg_restore 출력 뒤에 이어지면 search_path가 비어 있으므로 영속 객체는 schema를 붙여 부른다.

-- 같은 외부 식별자를 가진 후보다. 원천 계정만 있는 업체는 후보가 여럿일 수 있다.
create temp table candidate as
select 'auction_attempt'::text as kind, m.id as old_id, a.auction_attempt_id as new_id
from map_auction_attempt m
join core.auction_attempt a on a.source_system = m.source_system and a.external_bid_id = m.external_bid_id
union
select 'code_value', m.id, v.code_value_id
from map_code_value m
join core.code_scheme s on s.namespace = m.namespace
join core.code_value v on v.code_scheme_id = s.code_scheme_id and v.code = m.code
union
select 'supplier_party', m.id, p.supplier_party_id
from map_supplier_party m
join core.code_scheme s on s.namespace = m.namespace
join core.code_value v on v.code_scheme_id = s.code_scheme_id and v.code = m.code
join core.supplier_party p on p.business_number_code_value_id = v.code_value_id
where m.key_kind = 'business_number'
union
select 'supplier_party', m.id, a.supplier_party_id
from map_supplier_party m
join core.code_scheme s on s.namespace = m.namespace
join core.code_value v on v.code_scheme_id = s.code_scheme_id and v.code = m.code
join core.source_supplier_account a on a.account_code_value_id = v.code_value_id
where m.key_kind = 'account'
union
select 'raw_observation', m.id, o.observation_id
from map_raw_observation m
join ingest.raw_observation o
  on o.source = m.source and o.content_sha256 = m.content_sha256 and o.fetched_at = m.fetched_at;

-- 같은 ID가 후보면 그대로 둔다. 아니면 후보가 하나일 때만 잇는다. 여럿이면 추측하지 않는다.
create temp table link as
select r.kind, r.id as old_id,
  case when bool_or(c.new_id = r.id) then r.id
       when count(c.new_id) = 1 then min(c.new_id) end as new_id
from referenced r
left join candidate c on c.kind = r.kind and c.old_id = r.id
group by r.kind, r.id;

create temp table identity_text as
select 'auction_attempt'::text as kind, id, source_system || ' ' || external_bid_id as identity from map_auction_attempt
union all
select 'supplier_party', id, string_agg(namespace || ' ' || code, ', ' order by namespace, code) from map_supplier_party group by id
union all
select 'code_value', id, namespace || ' ' || code from map_code_value
union all
select 'raw_observation', id, source || ' ' || content_sha256 || ' ' || fetched_at from map_raw_observation;

-- 사본의 ID 자리를 다른 대상이 차지했으면 그 행은 엉뚱한 공고·업체를 가리키게 된다. 되살리는 동안 수집이 돈 경우다.
do $$
declare
  occupied text;
begin
  select string_agg(l.kind || ' ' || l.old_id, ', ') into occupied
  from link l
  join identity_text i on i.kind = l.kind and i.id = l.old_id
  where l.new_id is distinct from l.old_id
    and case l.kind
      when 'auction_attempt' then exists (select 1 from core.auction_attempt x where x.auction_attempt_id = l.old_id)
      when 'supplier_party' then exists (select 1 from core.supplier_party x where x.supplier_party_id = l.old_id)
      when 'code_value' then exists (select 1 from core.code_value x where x.code_value_id = l.old_id)
      when 'raw_observation' then exists (select 1 from ingest.raw_observation x where x.observation_id = l.old_id)
    end;
  if occupied is not null then
    raise exception '사본의 ID를 다른 대상이 쓰고 있다: %. 수집을 멈춘 채 전체 백업부터 다시 되살린다.', left(occupied, 500);
  end if;
end $$;

-- 사본이 쓴 ID는 새 수집에 다시 내주지 않는다. 전체 백업이 사본보다 오래되면 sequence가 그 ID보다 뒤에 있다.
select pg_catalog.setval(s.sequence_name, greatest(
  coalesce(pg_catalog.pg_sequence_last_value(s.sequence_name), 1),
  coalesce((select max(r.id) from referenced r where r.kind = s.kind), 1)))
from (
  select kind, pg_catalog.pg_get_serial_sequence(table_name, column_name)::regclass as sequence_name
  from (values
    ('auction_attempt', 'core.auction_attempt', 'auction_attempt_id'),
    ('supplier_party', 'core.supplier_party', 'supplier_party_id'),
    ('code_value', 'core.code_value', 'code_value_id'),
    ('raw_observation', 'ingest.raw_observation', 'observation_id')
  ) t (kind, table_name, column_name)
) s;

create temp table unresolved (
  kind text, internal_id bigint, external_identity text, table_name text, column_name text, row_count bigint
);

do $$
declare
  r record;
begin
  for r in select * from refs loop
    if r.is_array then
      execute format(
        'update app.%1$I t set %2$I = array(select coalesce(l.new_id, x.v) from unnest(t.%2$I) with ordinality x(v, n)
           left join link l on l.kind = %3$L and l.old_id = x.v order by x.n)
         where exists (select 1 from unnest(t.%2$I) x(v) join link l on l.kind = %3$L and l.old_id = x.v and l.new_id <> l.old_id)',
        r.table_name, r.column_name, r.kind);
      execute format(
        'insert into unresolved select %3$L, x.v, i.identity, %1$L, %2$L, count(*)
         from app.%1$I t cross join unnest(t.%2$I) x(v)
         join link l on l.kind = %3$L and l.old_id = x.v and l.new_id is null
         left join identity_text i on i.kind = l.kind and i.id = l.old_id
         group by x.v, i.identity',
        r.table_name, r.column_name, r.kind);
    else
      execute format(
        'update app.%1$I t set %2$I = l.new_id from link l
         where l.kind = %3$L and l.old_id = t.%2$I and l.new_id <> l.old_id',
        r.table_name, r.column_name, r.kind);
      execute format(
        'insert into unresolved select %3$L, t.%2$I, i.identity, %1$L, %2$L, count(*)
         from app.%1$I t
         join link l on l.kind = %3$L and l.old_id = t.%2$I and l.new_id is null
         left join identity_text i on i.kind = l.kind and i.id = l.old_id
         group by t.%2$I, i.identity',
        r.table_name, r.column_name, r.kind);
    end if;
  end loop;
end $$;

\copy (select * from unresolved order by kind, internal_id, table_name, column_name) to 'unresolved.csv' with (format csv, header)
