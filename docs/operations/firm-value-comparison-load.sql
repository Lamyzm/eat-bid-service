-- 책임: 저장소 밖에서 셈한 업체×달 CSV를 검사하고 `mart`의 발행 하나로 한 transaction에 넣는다(ADR 0162). 절차는 firm-value-comparison.md다.
--
-- 표준 입력: 머리줄이 있는 CSV `supplier_party_id,month,compared,actual,replay,expected`.
-- psql 변수: from_month, through_month(`2026-11` 꼴), model_version, computed_at(시간대가 있는 시각).
-- 검사에 하나라도 걸리면 아무것도 남기지 않고 0이 아닌 코드로 끝난다.
\set ON_ERROR_STOP on
begin;

create temp table comparison_input (
  supplier_party_id bigint, month text, compared integer, actual integer, replay integer, expected numeric
) on commit drop;
create temp table comparison_period on commit drop as
  select (:'from_month' || '-01')::date as from_month, (:'through_month' || '-01')::date as through_month;

\copy comparison_input from pstdin with (format csv, header true)

do $$
declare
  problem text;
begin
  if not exists (select 1 from comparison_input) then
    raise exception '입력에 줄이 없다';
  end if;
  select string_agg(format('%s %s줄', reason, amount), ', ') into problem
    from (
      select '빈 칸' as reason, count(*) as amount from comparison_input
       where supplier_party_id is null or month is null or compared is null or actual is null or replay is null or expected is null
      union all
      select '달 꼴 오류', count(*) from comparison_input where month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
      union all
      select '기간 밖의 달', count(*) from comparison_input cross join comparison_period period
       where month < to_char(period.from_month, 'YYYY-MM') or month > to_char(period.through_month, 'YYYY-MM')
      union all
      select '범위 위반', count(*) from comparison_input
       where compared <= 0 or actual not between 0 and compared or replay not between 0 and compared or not (expected between 0 and compared)
      union all
      select '중복', coalesce(sum(repeated), 0) from (
        select count(*) as repeated from comparison_input group by supplier_party_id, month having count(*) > 1
      ) duplicates
      union all
      select '모르는 업체 번호', count(*) from comparison_input input
       where not exists (select 1 from core.supplier_party party where party.supplier_party_id = input.supplier_party_id)
    ) checks
   where amount > 0;
  if problem is not null then
    raise exception '넣지 않았다: %', problem;
  end if;
end
$$;

with published as (
  insert into mart.firm_value_comparison_build (from_month_kst, through_month_kst, model_version, computed_at, published_at, row_count)
  select period.from_month, period.through_month, :'model_version', :'computed_at'::timestamptz, clock_timestamp(),
         (select count(*) from comparison_input)
    from comparison_period period
  returning comparison_build_id, row_count
), lines as (
  insert into mart.firm_value_comparison (
    comparison_build_id, supplier_party_id, opened_month_kst, compared_bid_count, actual_award_count, replay_award_count, expected_award_count)
  select published.comparison_build_id, input.supplier_party_id, (input.month || '-01')::date,
         input.compared, input.actual, input.replay, input.expected
    from published cross join comparison_input input
  returning supplier_party_id
)
select published.comparison_build_id, published.row_count,
       (select count(*) from lines) as inserted_rows,
       (select count(distinct supplier_party_id) from lines) as firms
  from published;

commit;
