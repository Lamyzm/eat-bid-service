"""모듈 책임: 전체 백업 → 나중의 `app` 사본 → 대응표 확인을 일회용 PostgreSQL에서 실제 스크립트로 돌려 검증한다(#1619).

사본은 `infra/base/workflows/db-app-copy.yaml`의 덤프 스크립트 그대로, 되살리기는 `tools/ops/app-copy-restore.sh` 그대로다.
"""

from __future__ import annotations

import csv
import io
import subprocess
from collections.abc import Iterator
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

import psycopg
import pytest
import yaml

from eatbid.monitoring.backup import APP_COPY

from .conftest import (
    EMPTY_DATABASE,
    REPOSITORY_ROOT,
    MigratedDatabase,
    _run_admin_sql,
)

_매니페스트 = REPOSITORY_ROOT / "infra/base/workflows/db-app-copy.yaml"
_도구 = REPOSITORY_ROOT / "tools/ops"
_APP_표_행수 = (
    "principal",
    "workspace",
    "account_seat",
    "market_seat",
    "auction_amount_assignment",
    "operator_recent_firm",
    "workspace_region_preference_area",
    "registered_business_area_change",
)


def _사본_스크립트() -> tuple[str, str]:
    문서 = yaml.safe_load(_매니페스트.read_text(encoding="utf-8"))
    template = 문서["spec"]["workflowSpec"]["templates"][0]
    dump = next(c for c in template["containerSet"]["containers"] if c["name"] == "dump")
    appname = next(e["value"] for e in dump["env"] if e["name"] == "PGAPPNAME")
    return dump["args"][0], appname


def _실행(container: str, script: str, *, database: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    # 글자 mode로 넘기면 Windows에서 줄 끝이 CRLF가 되어 컨테이너의 sh가 읽지 못한다.
    completed = subprocess.run(
        [
            "docker", "exec", "-i",
            "-e", "PGUSER=eatbid", "-e", "PGPASSWORD=eatbid-task13",
            "-e", "PGHOST=127.0.0.1", "-e", f"PGDATABASE={database}",
            container, "sh",
        ],
        input=script.encode(),
        check=False,
        capture_output=True,
    )
    result = subprocess.CompletedProcess(
        completed.args,
        completed.returncode,
        completed.stdout.decode(errors="replace"),
        completed.stderr.decode(errors="replace"),
    )
    assert not check or result.returncode == 0, result.stderr[-3000:]
    return result


class _자리:
    """시험 하나가 컨테이너 안에 만드는 DB와 폴더다. 끝나면 모두 지운다."""

    def __init__(self, session: MigratedDatabase) -> None:
        self.session = session
        self.container = session.container_name
        self.root = f"/tmp/app-copy-{uuid4().hex}"
        self.databases: list[str] = []
        _실행(self.container, f"mkdir -p {self.root}", database="eatbid")

    def database(self, template: str | None) -> str:
        name = f"eatbid_{uuid4().hex}"
        suffix = f" template {template}" if template else ""
        _run_admin_sql(self.session, f"create database {name}{suffix}")
        self.databases.append(name)
        return name

    def connect(self, name: str) -> psycopg.Connection[tuple[object, ...]]:
        dsn = urlsplit(self.session.dsn)._replace(path=f"/{name}").geturl()
        return psycopg.connect(dsn, autocommit=True)

    def 사본(self, database: str, label: str, *, check: bool = True) -> subprocess.CompletedProcess[str]:
        """YAML의 덤프 스크립트를 `/work`만 시험 폴더로 바꿔 돌린다."""
        script, appname = _사본_스크립트()
        work = f"{self.root}/{label}"
        return _실행(
            self.container,
            f"mkdir -p {work}\nexport PGAPPNAME={appname}\n" + script.replace("/work", work),
            database=database,
            check=check,
        )

    def close(self) -> None:
        for name in self.databases:
            _run_admin_sql(self.session, f"drop database {name} with (force)")
        _실행(self.container, f"rm -rf {self.root}", database="eatbid")


@pytest.fixture
def 자리(session_db: MigratedDatabase) -> Iterator[_자리]:
    place = _자리(session_db)
    try:
        yield place
    finally:
        place.close()


def _one(connection: psycopg.Connection[tuple[object, ...]], sql: str, *parameters: object) -> int:
    row = connection.execute(sql.encode(), parameters).fetchone()
    assert row is not None
    value = row[0]
    assert isinstance(value, int)
    return value


def _공고(connection: psycopg.Connection[tuple[object, ...]], external: str) -> int:
    return _one(
        connection,
        "insert into core.auction_attempt (source_system, external_bid_id) values ('eat', %s)"
        " returning auction_attempt_id",
        external,
    )


def _코드(connection: psycopg.Connection[tuple[object, ...]], code: str) -> int:
    scheme = connection.execute(
        b"select code_scheme_id from core.code_scheme order by code_scheme_id limit 1"
    ).fetchone()
    assert scheme is not None
    return _one(
        connection,
        "insert into core.code_value (code_scheme_id, code) values (%s, %s) returning code_value_id",
        scheme[0],
        code,
    )


def _업체(connection: psycopg.Connection[tuple[object, ...]], code: str) -> int:
    number = _코드(connection, code)
    return _one(
        connection,
        "insert into core.supplier_party (type, business_number_code_value_id) values ('business', %s)"
        " returning supplier_party_id",
        number,
    )


def _관측(connection: psycopg.Connection[tuple[object, ...]]) -> int:
    """배정의 근거가 되는 원본 관측 한 건이다. 앞선 실행·요청·원본 객체까지 함께 만든다."""
    run_id, digest = uuid4(), uuid4().hex + uuid4().hex
    connection.execute(
        b"insert into ingest.run (run_id, mode, status, build_sha, parser_version, started_at,"
        b" expected_count, captured_count, published_count)"
        b" values (%s, 'backfill', 'planned', %s, 'eat-v2', now(), 0, 0, 0)",
        (run_id, "f" * 64),
    )
    unit = _one(
        connection,
        "insert into ingest.request_unit (run_id, source, endpoint, request_params, request_params_hash,"
        " expected_count, observed_count, status)"
        " values (%s, 'eat', '/bid-detail', '{}'::jsonb, %s, 0, 0, 'captured') returning request_unit_id",
        run_id,
        digest,
    )
    connection.execute(
        b"insert into ingest.raw_blob (content_sha256, object_key, byte_length, content_type,"
        b" content_encoding, stored_at) values (%s, %s, 10, 'application/xml', 'gzip', now())",
        (digest, f"raw/eat/bid-detail/{digest}.xml.gz"),
    )
    return _one(
        connection,
        "insert into ingest.raw_observation (run_id, request_unit_id, source, endpoint, request_params,"
        " fetched_at, http_status, content_sha256)"
        " values (%s, %s, 'eat', '/bid-detail', '{}'::jsonb, now(), 200, %s) returning observation_id",
        run_id,
        unit,
        digest,
    )


def _고객_기록(
    connection: psycopg.Connection[tuple[object, ...]],
    *,
    principal: int,
    workspace: int,
    seat: int,
    attempt: int,
    party: int,
    observation: int,
    area: int,
) -> None:
    connection.execute(
        b"insert into app.auction_amount_assignment (auction_attempt_id, workspace_id, market_seat_id, kind,"
        b" basis_observation_id, rule_version, candidate_market_seat_ids, recorded_at)"
        b" values (%s, %s, %s, 'took', %s, 'v1', array[%s::bigint], now())",
        (attempt, workspace, seat, observation, seat),
    )
    connection.execute(
        b"insert into app.operator_recent_firm (principal_id, supplier_party_id, viewed_at) values (%s, %s, now())",
        (principal, party),
    )
    connection.execute(
        b"insert into app.workspace_region_preference_area (workspace_id, code_value_id) values (%s, %s)",
        (workspace, area),
    )


def _행수(connection: psycopg.Connection[tuple[object, ...]]) -> dict[str, int]:
    return {table: _one(connection, f"select count(*)::int from app.{table}") for table in _APP_표_행수}


def _연결(connection: psycopg.Connection[tuple[object, ...]]) -> list[tuple[object, ...]]:
    """`app` 행이 가리키는 공고·업체·지역을 외부 식별자로 읽는다."""
    return connection.execute(
        b"""
        select 'attempt', a.external_bid_id from app.auction_amount_assignment t
          left join core.auction_attempt a using (auction_attempt_id)
        union all
        select 'party', v.code from app.operator_recent_firm t
          left join core.supplier_party p using (supplier_party_id)
          left join core.code_value v on v.code_value_id = p.business_number_code_value_id
        union all
        select 'area', v.code from app.workspace_region_preference_area t
          left join core.code_value v on v.code_value_id = t.code_value_id
        order by 1, 2
        """
    ).fetchall()


def _못_이은_목록(자리: _자리, bundle: str) -> list[dict[str, str]]:
    text = _실행(자리.container, f"cat {bundle}.unresolved.csv", database="eatbid").stdout
    return list(csv.DictReader(io.StringIO(text)))


def _되살리기_도구(자리: _자리) -> str:
    scripts = f"{자리.root}/ops"
    _실행(자리.container, f"mkdir -p {scripts}", database="eatbid")
    for name in ("app-copy-restore.sh", "app-copy-prepare.sql", "app-copy-link.sql"):
        subprocess.run(
            ["docker", "cp", str(Path(_도구) / name), f"{자리.container}:{scripts}/{name}"],
            check=True,
            capture_output=True,
        )
    return f"{scripts}/app-copy-restore.sh"


def test_전체_백업_뒤의_app_사본을_덮어도_행이_남고_외부_식별자로_다시_이어진다(자리: _자리) -> None:
    source = 자리.database(EMPTY_DATABASE)
    with 자리.connect(source) as connection:
        principal = _one(connection, "insert into app.principal default values returning principal_id")
        workspace = _one(
            connection, "insert into app.workspace (name) values ('시험 계정') returning workspace_id"
        )
        region, item = _코드(connection, "region-1"), _코드(connection, "item-1")
        seat = _one(
            connection,
            "insert into app.market_seat (workspace_id, region_code_value_id, item_code_value_id, state,"
            " starts_at, ends_at, priority_started_at)"
            " values (%s, %s, %s, 'held', now(), now() + interval '1 day', now()) returning market_seat_id",
            workspace,
            region,
            item,
        )
        connection.execute(
            b"insert into app.account_seat (workspace_id, region_code_value_id, item_code_value_id, added_at,"
            b" added_by_principal_id) values (%s, %s, %s, now(), %s)",
            (workspace, region, item, principal),
        )
        old_attempt = _공고(connection, "BID-OLD")
        old_party = _업체(connection, "NUMBER-OLD")
        connection.execute(
            b"insert into app.workspace_region_preference (workspace_id, confirmed_by_principal_id) values (%s, %s)",
            (workspace, principal),
        )
        _고객_기록(
            connection,
            principal=principal,
            workspace=workspace,
            seat=seat,
            attempt=old_attempt,
            party=old_party,
            observation=_관측(connection),
            area=region,
        )

    # 매시 전체 백업 자리다.
    full = f"{자리.root}/full.dump"
    _실행(자리.container, f"pg_dump --format=custom --no-owner --no-privileges --file={full}", database=source)

    # 전체 백업 뒤에 새 공고·업체·지역 코드가 생기고 고객 기록이 그것을 가리킨다.
    with 자리.connect(source) as connection:
        new_attempt = _공고(connection, "BID-NEW")
        new_party = _업체(connection, "NUMBER-NEW")
        new_area = _코드(connection, "region-2")
        _고객_기록(
            connection,
            principal=principal,
            workspace=workspace,
            seat=seat,
            attempt=new_attempt,
            party=new_party,
            observation=_관측(connection),
            area=new_area,
        )
        connection.execute(
            b"insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)"
            b" values (%s, '0000000000', %s)",
            (workspace, principal),
        )
        connection.execute(
            b"insert into app.registered_business_area_change (registered_business_id, added_code_value_ids,"
            b" changed_by_principal_id, changed_at) select registered_business_id, array[%s::bigint, %s::bigint],"
            b" %s, now() from app.registered_business",
            (region, new_area, principal),
        )
        expected_rows = _행수(connection)
        expected_links = _연결(connection)

    자리.사본(source, "copy")
    bundle = f"{자리.root}/copy/app.tar"
    size = int(_실행(자리.container, f"wc -c < {bundle}", database=source).stdout)
    # 감시의 최소 크기가 정상 사본을 잘린 것으로 보지 않는다.
    assert size > APP_COPY.minimum_bytes
    members = _실행(자리.container, f"tar -tf {bundle}", database=source).stdout
    assert "app.dump" in members and "map_auction_attempt.csv" in members

    target = 자리.database(None)
    _실행(
        자리.container,
        f"pg_restore --no-owner --no-privileges --exit-on-error --dbname={target} {full}",
        database=target,
    )
    restore = _되살리기_도구(자리)
    _실행(자리.container, f"sh {restore} load {bundle}", database=target)

    with 자리.connect(target) as connection:
        assert _행수(connection) == expected_rows
        # 사본에만 있는 공고·업체·코드·관측은 지우지 않고 목록으로 낸다.
        rows = _못_이은_목록(자리, bundle)
        assert {row["kind"] for row in rows} == {
            "auction_attempt",
            "supplier_party",
            "code_value",
            "raw_observation",
        }
        assert {
            (row["kind"], row["external_identity"].split(" ", 1)[1])
            for row in rows
            if row["kind"] != "raw_observation"
        } == {
            ("auction_attempt", "BID-NEW"),
            ("supplier_party", "NUMBER-NEW"),
            ("code_value", "region-2"),
        }
        # 다시 수집한 대상은 사본이 쓰던 ID를 받지 않는다. 받으면 고객 기록이 엉뚱한 공고를 가리킨다.
        recollected = _공고(connection, "BID-NEW")
        assert recollected > new_attempt
        assert _업체(connection, "NUMBER-NEW") > new_party

    _실행(자리.container, f"sh {restore} link {bundle}", database=target)

    with 자리.connect(target) as connection:
        assert _행수(connection) == expected_rows
        # region-2는 `_업체`가 만들지 않는 지역 코드라 아직 없다.
        # 원본 관측은 같은 것을 다시 만들 수 없어 목록에 남는다.
        assert {row["kind"] for row in _못_이은_목록(자리, bundle)} == {"code_value", "raw_observation"}
        _코드(connection, "region-2")

    _실행(자리.container, f"sh {restore} link {bundle}", database=target)

    with 자리.connect(target) as connection:
        assert [row["kind"] for row in _못_이은_목록(자리, bundle)] == ["raw_observation"]
        assert _연결(connection) == expected_links
        changed = connection.execute(
            b"select array(select v.code from unnest(c.added_code_value_ids) with ordinality x(id, n)"
            b" join core.code_value v on v.code_value_id = x.id order by x.n)"
            b" from app.registered_business_area_change c"
        ).fetchone()
        assert changed == (["region-1", "region-2"],)


def test_되살리는_동안_다른_공고가_사본의_ID를_쓰면_아무것도_바꾸지_않고_멈춘다(자리: _자리) -> None:
    source = 자리.database(EMPTY_DATABASE)
    with 자리.connect(source) as connection:
        principal = _one(connection, "insert into app.principal default values returning principal_id")
        party = _업체(connection, "NUMBER-A")
        connection.execute(
            b"insert into app.operator_recent_firm (principal_id, supplier_party_id, viewed_at) values (%s, %s, now())",
            (principal, party),
        )
    자리.사본(source, "copy")

    target = 자리.database(EMPTY_DATABASE)
    with 자리.connect(target) as connection:
        assert _업체(connection, "NUMBER-B") == party
    result = _실행(
        자리.container,
        f"sh {_되살리기_도구(자리)} load {자리.root}/copy/app.tar",
        database=target,
        check=False,
    )

    assert result.returncode != 0
    assert "다른 대상이 쓰고 있다" in result.stderr
    with 자리.connect(target) as connection:
        assert _one(connection, "select count(*)::int from app.principal") == 0


def test_마이그레이션이_app_표를_잠그면_사본은_짧게_실패하고_읽기_잠금과는_부딪히지_않는다(자리: _자리) -> None:
    source = 자리.database(EMPTY_DATABASE)
    dsn = urlsplit(자리.session.dsn)._replace(path=f"/{source}").geturl()

    # 전체 백업(pg_dump)이 쥐는 잠금이다.
    with psycopg.connect(dsn) as holder:
        holder.execute(b"lock table app.principal, core.auction_attempt in access share mode")
        자리.사본(source, "shared")

    with psycopg.connect(dsn) as migration:
        migration.execute(b"lock table app.principal in access exclusive mode")
        result = 자리.사본(source, "blocked", check=False)

    assert result.returncode != 0
    # pg_dump는 표 잠금 대기 상한을 statement_timeout으로 건다.
    assert "canceling statement due to statement timeout" in result.stderr
    assert "LOCK TABLE" in result.stderr
    assert _실행(자리.container, f"test ! -e {자리.root}/blocked/app.tar", database=source).returncode == 0
