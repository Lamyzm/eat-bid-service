-- eatbid 런타임 역할의 권한 계약이며 이 파일 하나만 권위가 있다.
-- apps/server/src/platform/database/database-readiness.ts의 readiness 계약과 dataplane 수집이
-- 요구하는 권한을 같은 문장으로 선언한다. 통합 테스트도 fixture를 따로 쓰지 않고 이 파일을 실행한다.
--
-- 왜 ConfigMap에 실어도 되는가: AGENTS 규칙 10이 금지하는 것은 Drizzle 밖에서 스키마를 만드는 DDL이다.
-- 이 파일은 테이블·컬럼·타입을 하나도 만들지 않고 Drizzle migration이 만든 객체에 GRANT/REVOKE만
-- 선언하는 DCL이라 DDL 단일 저작권과 충돌하지 않는다. 반대로 권한을 migration에 넣으면 환경마다
-- 다른 역할 이름이 schema 이력에 영구히 박혀 되돌릴 수 없다.
--
-- 왜 역할을 만들지 않는가: 역할 생성은 로그인 비밀번호를 요구하고 비밀번호의 진실 원천은 Infisical이다.
-- 저장소 파일이 비밀번호를 알 방법이 없으므로 역할은 "이미 있다"고 전제하고, 없으면 조용히 넘어가는
-- 대신 즉시 실패시켜 부트스트랩 누락이 배포 시점에 드러나게 한다. 역할·비밀번호 생성 절차는
-- infra/product/secret-contract.md의 사람 단계다.
--
-- 왜 superuser로 실행하는가: database 범위 TEMPORARY 회수와 ALTER DEFAULT PRIVILEGES FOR ROLE은
-- database 소유자이거나 해당 역할의 멤버여야 한다. 그 superuser 역할 이름은 Secret 값이라
-- 파일에 박지 않고 current_user로 읽는다.
--
-- 왜 두 grantor에 default privileges를 다는가: 앞으로의 표는 eatbid_migrator가 만들지만, 옛 클러스터
-- 덤프를 superuser로 복원한 표도 함께 산다. 둘 중 하나만 걸면 복원 뒤 새 migration 하나에 readiness가
-- 깨진다(2026-09-04·09-05 실측).
--
-- 컬럼 단위 GRANT는 여기서 만들지 않는다. PostgreSQL은 "모든 컬럼 권한 회수"를 표현할 수 없으므로
-- 컬럼 ACL이 생겼는지는 readiness 계약이 런타임에 거부한다.

do $$
declare
  required_role text;
  grantor text;
  db text := current_database();
begin
  foreach required_role in array array['eatbid_migrator', 'eatbid_api', 'eatbid_dataplane', 'eatbid_grafana'] loop
    if not exists (select 1 from pg_roles where rolname = required_role) then
      raise exception 'db-provisioning: 역할 %가 없다', required_role
        using hint = 'Infisical의 비밀번호로 역할을 먼저 만들어라(infra/product/secret-contract.md).';
    end if;
  end loop;

  -- database 범위: PUBLIC의 TEMP·CREATE를 걷어내고 세 역할에 CONNECT만 남긴다.
  execute format('revoke temporary, create on database %I from public', db);
  execute format('revoke all on database %I from eatbid_api', db);
  execute format('revoke all on database %I from eatbid_dataplane', db);
  execute format('grant connect on database %I to eatbid_api', db);
  execute format('grant connect on database %I to eatbid_dataplane', db);
  execute format('grant connect on database %I to eatbid_migrator', db);

  -- migrator만 DDL 저작자다. 스키마를 이미 소유했으면 no-op이고, 덤프 복원본처럼 superuser가
  -- 소유한 스키마에서는 이 grant가 있어야 migration이 표를 더할 수 있다.
  execute 'grant usage, create on schema ingest, core, app, mart, monitoring, drizzle to eatbid_migrator';

  -- API 역할: core·mart는 읽기, app만 쓰기, drizzle은 저널 한 장만, ingest·monitoring은 여섯 표 읽기만.
  execute 'grant usage on schema core, mart, app, drizzle to eatbid_api';
  execute 'revoke create on schema core, mart, app, drizzle, public from eatbid_api';
  execute 'revoke all on schema ingest from eatbid_api';
  execute 'grant select on all tables in schema core, mart to eatbid_api';
  execute 'revoke insert, update, delete, truncate, references, trigger '
          'on all tables in schema core, mart from eatbid_api';
  execute 'grant select, insert, update, delete on all tables in schema app to eatbid_api';
  execute 'revoke truncate, references, trigger on all tables in schema app from eatbid_api';
  execute 'revoke all on all tables in schema ingest from eatbid_api';
  -- 수집 관제(ADR 0092 결정 6)가 읽는 네 표와, 회차 요약 build 뒤에 수집된 공고를 찾는 발행 원장 두 표(ADR 0140)만 SELECT로
  -- 연다. 먼저 ingest·monitoring 표 전체를 회수해 옛 권한이 남지 않게 하고, default privilege는 주지 않는다 — 표가 늘어도
  -- 서버가 저절로 읽지 못하게 하는 것이 경계다. 서버 준비 검사의 허용 목록(`database-readiness.ts`)이 이 목록보다 먼저 배포돼야 한다.
  -- 발행 원장 두 표는 서버가 읽는 열만 연다. 위의 표 전체 회수가 옛 열 권한도 함께 거둔다.
  -- raw 관측·정규화 본문과 알림 원장은 서버가 읽을 이유가 없고, 쓰기는 수집기·감시 평가기의 몫이다.
  execute 'revoke all on schema monitoring from eatbid_api';
  execute 'grant usage on schema ingest, monitoring to eatbid_api';
  execute 'revoke all on all tables in schema monitoring from eatbid_api';
  execute 'grant select on ingest.run, monitoring.violation, monitoring.round to eatbid_api';
  execute 'grant select (publication_id, run_id, status, activated_at, projection_progressed_at) on ingest.publication to eatbid_api';
  execute 'grant select (publication_id, normalized_record_id) on ingest.publication_record to eatbid_api';
  -- 수집 모드 표는 #574 무렵의 migration이 만든다. 그보다 옛 DB에도 이 파일이 실패 없이 닿게 표가 있을 때만 준다.
  if to_regclass('ingest.collection_source') is not null then
    execute 'grant select on ingest.collection_source to eatbid_api';
  end if;
  execute 'revoke all on all tables in schema drizzle from eatbid_api';
  execute 'grant select on table drizzle.__drizzle_migrations to eatbid_api';
  execute 'revoke all on all tables in schema public from eatbid_api';
  -- app의 키는 GENERATED ALWAYS AS IDENTITY라 삽입에 sequence ACL이 필요 없다. 시퀀스 권한이
  -- 하나라도 붙으면 readiness가 거부한다.
  execute 'revoke all on all sequences in schema core, mart, app, ingest, monitoring, drizzle, public '
          'from eatbid_api';

  -- dataplane 역할: 수집·정규화·투영이 쓰는 ingest·core와 mart 빌드가 쓰는 mart. 2026-09-05에
  -- 권한이 전혀 없어 수집 discover 단계가 exit 64로 죽었다. app은 이 workload가 건드리지 않는다.
  --
  -- 왜 mart에 DML을 주는가: mart 빌드를 Argo `marts` 단계가 실행하므로 이 역할이 build 원장과 mart
  -- 행을 쓴다(ADR 0034). CREATE는 주지 않는다 — 런타임 DDL의 저작자는 Drizzle 하나뿐이고(AGENTS 10)
  -- 활성 build 전환도 표를 만들거나 바꾸지 않고 UPDATE 둘로 끝난다.
  execute 'grant usage on schema ingest, core, mart, drizzle to eatbid_dataplane';
  execute 'revoke create on schema ingest, core, mart, drizzle from eatbid_dataplane';
  execute 'grant select, insert, update, delete on all tables in schema ingest, core, mart '
          'to eatbid_dataplane';
  execute 'grant usage, select, update on all sequences in schema ingest, core, mart '
          'to eatbid_dataplane';
  execute 'grant select on all tables in schema drizzle to eatbid_dataplane';
  -- app에서 읽는 자리는 다섯이다. 첫째는 학습 맞춤 스위치다(ADR 0076 결정 3). 값 계산 대상이 "켜진 업체"라서 그 한 줄을
  -- 읽어야 하고, 그 밖의 사용자 작성 상태에는 여전히 닿지 않는다 -- schema 전체 grant나 default privilege를 주면
  -- app에 표가 늘 때마다 dataplane이 저절로 읽게 된다. 쓰기는 주지 않는다. 마이그레이션 전에 이 스크립트가 돌 수
  -- 있으므로 표가 있을 때만 준다.
  execute 'grant usage on schema app to eatbid_dataplane';
  execute 'revoke create on schema app from eatbid_dataplane';
  execute 'revoke all on all tables in schema app from eatbid_dataplane';
  execute 'revoke all on all sequences in schema app from eatbid_dataplane';
  if to_regclass('app.learned_pick_enablement') is not null then
    execute 'grant select on app.learned_pick_enablement to eatbid_dataplane';
  end if;
  -- 둘째 자리는 운영 사건 표다(ADR 0089 결정 10). 15분 감시가 새 고객·만료 7일 전 알림을 보내려고 읽는다. 서버가 보낼 사실을
  -- 쓰는 순간 그 줄에 굳혀 두므로 사업장·이용권·계정 표는 열지 않는다. 쓰기는 주지 않는다.
  if to_regclass('app.operator_event') is not null then
    execute 'grant select on app.operator_event to eatbid_dataplane';
  end if;
  -- 셋째 자리는 값 계산 대상 view다(ADR 0089 결정 6). 이용권 계정의 학습 업체를 이 view가 정하고 값 build가 SELECT만 한다.
  -- view는 소유자 권한으로 이용권·사업장·학습 지정 표를 읽으므로 그 표들은 열지 않는다. 옛 학습 맞춤 스위치 grant는 그 표를
  -- 지울 때 함께 거둔다.
  if to_regclass('app.learned_pick_value_target') is not null then
    execute 'grant select on app.learned_pick_value_target to eatbid_dataplane';
  end if;
  -- 넷째 자리는 확인 대상 표다(ADR 0090 결정 8). 운영자가 넣은 업체 한 곳씩의 재생 성적을 5분 예약이 만들려고 확인 중인 줄과
  -- 뺀 줄을 읽는다. 계산 상태는 mart에 쓰고 이 표에는 쓰지 않으므로 SELECT만 준다.
  if to_regclass('app.value_check_target') is not null then
    execute 'grant select on app.value_check_target to eatbid_dataplane';
  end if;
  -- 다섯째 자리는 값 도달 감시다(ADR 0119 결정 2, #850). 값 대상 view가 틀려도 함께 침묵하지 않도록 15분 감시가 등록 사업장을
  -- view를 거치지 않고 등록 표·이용권 표에서 직접 센다. 그 판정에 드는 열만 SELECT로 준다 — 결제자 이름·메모·만든 사람 같은 열은
  -- 열지 않는다. 쓰기는 주지 않는다.
  if to_regclass('app.registered_business') is not null then
    execute 'grant select (workspace_id, registered_business_id, business_number, registered_at, revoked_at) '
            'on app.registered_business to eatbid_dataplane';
  end if;
  if to_regclass('app.account_pass') is not null then
    execute 'grant select (workspace_id, starts_at, ends_at, canceled_at) on app.account_pass to eatbid_dataplane';
  end if;
  -- 발행 제외 원장(ingest.publication_exclusion, ADR 0061)을 validate가 쓰는 권한도 위 ingest 전체 DML과
  -- 아래 migrator default privilege가 준다. 표마다 따로 주지 않는 이유는 수집 단계가 ingest의 어느 표에나 쓰는
  -- 것이 이 역할의 정의라서다 — 표별 grant를 두면 새 표마다 빠뜨릴 자리가 생긴다.

  -- 감시 회차(check-expectations)가 monitoring.round에 회차당 한 행을 쌓고(EAT-227), monitoring.violation의
  -- 열린 행에 관측·해소·재알림 시각을 갱신한다(ADR 0054). 지우지는 않는다 — 해소된 위반은 이력이다.
  -- API 역할은 위에서 수집 관제가 읽는 두 표(violation·round)의 SELECT만 받는다.
  execute 'grant usage on schema monitoring to eatbid_dataplane';
  execute 'revoke create on schema monitoring from eatbid_dataplane';
  execute 'grant select, insert, update on all tables in schema monitoring to eatbid_dataplane';
  execute 'revoke delete, truncate, references, trigger '
          'on all tables in schema monitoring from eatbid_dataplane';

  -- Grafana 역할: 화면이 읽는 monitoring(회차 지표)과 mart(파생 표)만, SELECT만. ingest·core·app은
  -- 닿지 않는다 — 대시보드가 원본이나 사용자 상태를 읽을 이유가 없고, 화면 자격이 새도 그 둘은
  -- 안전해야 한다(ADR 0046 결정 4, EAT-174).
  execute format('revoke all on database %I from eatbid_grafana', db);
  execute format('grant connect on database %I to eatbid_grafana', db);
  execute 'grant usage on schema monitoring, mart to eatbid_grafana';
  execute 'revoke create on schema monitoring, mart, public from eatbid_grafana';
  execute 'grant select on all tables in schema monitoring, mart to eatbid_grafana';
  execute 'revoke insert, update, delete, truncate, references, trigger '
          'on all tables in schema monitoring, mart from eatbid_grafana';
  execute 'revoke all on schema ingest, core, app, drizzle from eatbid_grafana';
  -- 크롤러 진척 대시보드(ADR 0054 설계 D6)가 읽는 ingest의 자리 여섯만 연다. 진도 뷰, 보류 결정, run·publication
  -- 원장, 격리 사유, 발행 제외 원장(ADR 0061)이다. raw 관측·요청 단위·정규화 본문에는 여전히 닿지 않으며 default
  -- privilege도 주지 않는다 — ingest에 표가 늘어도 Grafana가 저절로 읽지 못하게 하는 것이 경계다.
  execute 'grant usage on schema ingest to eatbid_grafana';
  execute 'grant select on ingest.backfill_coverage, ingest.run, ingest.publication, ingest.normalization_attempt to eatbid_grafana';
  if to_regclass('ingest.source_hold') is not null then
    execute 'grant select on ingest.source_hold to eatbid_grafana';
  end if;
  -- 발행에서 뺀 공고가 무엇이고 왜인지를 대시보드가 사유 코드별로 보여야 알려진 구멍이 이름을 갖는다(ADR 0061
  -- 결정 5). 마이그레이션 전에 이 스크립트가 돌 수 있으므로 표가 있을 때만 준다.
  if to_regclass('ingest.publication_exclusion') is not null then
    execute 'grant select on ingest.publication_exclusion to eatbid_grafana';
  end if;
  -- 학습 맞춤 mart 두 표만 Grafana에서 거둔다(ADR 0076 결정 2). 위의 mart 전체 SELECT와 아래 default privilege가
  -- 새 표에도 자동으로 붙으므로 그 뒤에서 되돌리는 자리다. 고객 업체의 공고별 값과 모형 가중치가 대시보드 자격으로
  -- 읽히지 않게 하려는 것이고, 대시보드가 이 둘을 읽을 이유는 없다. 표가 마이그레이션(sync-wave 1)으로 생긴 뒤
  -- 이 Job(wave 2)이 돌기 전까지는 default privilege로 SELECT가 붙어 있으므로, 그 창은 한 동기화 안이다.
  if to_regclass('mart.learned_pick_model') is not null then
    execute 'revoke all on mart.learned_pick_model from eatbid_grafana';
  end if;
  if to_regclass('mart.learned_pick_value') is not null then
    execute 'revoke all on mart.learned_pick_value from eatbid_grafana';
  end if;
  -- 값 build마다 계산한·건너뛴 업체 집합도 고객 업체 목록이라 같은 이유로 거둔다.
  if to_regclass('mart.learned_pick_value_firm') is not null then
    execute 'revoke all on mart.learned_pick_value_firm from eatbid_grafana';
  end if;
  -- 확인 대상 재생 성적은 영업 상담 중인 업체의 달별 성적이라 같은 이유로 거둔다(ADR 0090 결정 6).
  if to_regclass('mart.value_model_score') is not null then
    execute 'revoke all on mart.value_model_score from eatbid_grafana';
  end if;
  if to_regclass('mart.value_model_score_target') is not null then
    execute 'revoke all on mart.value_model_score_target from eatbid_grafana';
  end if;
  -- 공고마다의 재생 값은 고객 업체가 넣은 공고 목록과 그 값이라 달 성적보다 더 거둔다(ADR 0128).
  if to_regclass('mart.value_model_score_round') is not null then
    execute 'revoke all on mart.value_model_score_round from eatbid_grafana';
  end if;
  -- 공고별 지연 view는 소유자 권한으로 ingest·core·mart를 읽는다(ADR 0115 결정 2). 위 monitoring 전체 SELECT가 붙으면
  -- 대시보드 자격이 그 view를 통해 ingest·core에 닿게 되므로 거둔다. 읽는 쪽은 기대 평가기(dataplane)와 관제 화면이다.
  if to_regclass('monitoring.auction_latency') is not null then
    execute 'revoke all on monitoring.auction_latency from eatbid_grafana';
  end if;

  -- 조사용 읽기 역할(ADR 0154): 사람과 에이전트가 운영을 조사할 때 쓴다. SELECT만 준다. 수집·업무 사실·파생·감시는 모두 읽고,
  -- app은 아래에 적은 열만 읽는다. app에는 고객의 이름·이메일·전화번호·주소·등록 번호와 로그인 세션이 있으므로 표 전체를 열지 않고,
  -- 사람이 쓴 글(메모·까닭)도 열지 않는다. 표나 열이 늘어도 여기 적기 전에는 보이지 않는다. 기관 담당자 연락처가 들 수 있는
  -- 정규화 본문(normalized_payload)도 뺀다.
  --
  -- 위의 네 역할과 달리 없어도 멈추지 않는다. 제품이 쓰지 않는 역할이라 없다고 배포를 막을 까닭이 없다. 만든 뒤의 다음 sync가
  -- 권한을 준다. default privilege를 두지 않는 것도 같은 까닭이다. 이 Job이 sync마다 migration 바로 뒤에 돈다.
  if exists (select 1 from pg_roles where rolname = 'eatbid_ops_read') then
    execute format('revoke all on database %I from eatbid_ops_read', db);
    execute format('grant connect on database %I to eatbid_ops_read', db);
    execute 'revoke all on all tables in schema ingest, core, mart, monitoring, app, drizzle, public from eatbid_ops_read';
    execute 'revoke all on all sequences in schema ingest, core, mart, monitoring, app, drizzle, public from eatbid_ops_read';
    execute 'revoke create on schema ingest, core, mart, monitoring, app, drizzle, public from eatbid_ops_read';
    execute 'grant usage on schema ingest, core, mart, monitoring, app, drizzle to eatbid_ops_read';
    execute 'grant select on all tables in schema ingest, core, mart, monitoring, drizzle to eatbid_ops_read';
    execute 'revoke all on ingest.normalized_record from eatbid_ops_read';
    execute 'grant select (normalized_record_id, observation_id, record_type, source_entity_id, parser_version, normalized_at) '
            'on ingest.normalized_record to eatbid_ops_read';
    execute 'grant select (account_pass_id, workspace_id, starts_at, ends_at, created_at, canceled_at) '
            'on app.account_pass to eatbid_ops_read';
    execute 'grant select (registered_business_id, workspace_id, registered_at, revoked_at) '
            'on app.registered_business to eatbid_ops_read';
    execute 'grant select on app.learned_pick_value_target to eatbid_ops_read';
    execute 'grant select (value_check_target_id, supplier_party_id, period_months, added_at, removed_at) '
            'on app.value_check_target to eatbid_ops_read';
    execute 'grant select (operator_event_id, workspace_id, kind, occurred_at) on app.operator_event to eatbid_ops_read';
  end if;

  foreach grantor in array array['eatbid_migrator', current_user] loop
    execute format(
      'alter default privileges for role %I in schema monitoring '
      'grant select, insert, update on tables to eatbid_dataplane', grantor);
    execute format(
      'alter default privileges for role %I in schema monitoring, mart '
      'grant select on tables to eatbid_grafana', grantor);
    execute format(
      'alter default privileges for role %I in schema core, mart '
      'grant select on tables to eatbid_api', grantor);
    execute format(
      'alter default privileges for role %I in schema app '
      'grant select, insert, update, delete on tables to eatbid_api', grantor);
    execute format(
      'alter default privileges for role %I in schema ingest, core, mart '
      'grant select, insert, update, delete on tables to eatbid_dataplane', grantor);
    execute format(
      'alter default privileges for role %I in schema ingest, core, mart '
      'grant usage, select, update on sequences to eatbid_dataplane', grantor);
  end loop;
end
$$;
