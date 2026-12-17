"""모듈 책임: 값 도달 감시의 선언(등록·그림자 등급·자리표)과 "값 받을 자격" 문장이 값 대상 view와 같은지를 DB 없이 고정한다."""

from __future__ import annotations

import re
from pathlib import Path

from eatbid.monitoring.expectations import EXPECTATIONS
from eatbid.monitoring.value_coverage import (
    REGISTERED_BUSINESS_CTES,
    VALUE_COVERAGE,
    VALUE_TARGET_DRIFT,
)
from eatbid.source.eat.code_schemes import BUSINESS_NUMBER

_REPO_ROOT = Path(__file__).parents[4]
_MIGRATIONS = _REPO_ROOT / "packages" / "db" / "drizzle"
_VIEW_HEAD = 'CREATE OR REPLACE VIEW "app"."learned_pick_value_target"'


def _flat(text: str) -> str:
    """주석을 빼고 공백을 하나로 접는다. 들여쓰기만 다른 같은 문장을 같다고 본다."""
    without_comments = re.sub(r"--[^\n]*", "", text)
    return re.sub(r"\s+", " ", without_comments).strip().lower()


def _latest_view_sql() -> str:
    """값 대상 view를 마지막으로 고친 마이그레이션의 SQL이다. 마이그레이션 폴더 이름은 시각 순이다."""
    found = [
        path
        for path in sorted(_MIGRATIONS.glob("*/migration.sql"))
        if _VIEW_HEAD in path.read_text(encoding="utf-8")
    ]
    assert found, "값 대상 view를 만드는 마이그레이션이 없다"
    return found[-1].read_text(encoding="utf-8")


def _lateral(text: str) -> str:
    flat = _flat(text)
    start = flat.index("cross join lateral (")
    end = flat.index(") party", start)
    return flat[start:end]


def test_값_도달_기대_둘은_선언_목록에_한_번씩_있고_그림자_동안은_보고에만_싣는다() -> (
    None
):
    keys = [기대.key for 기대 in EXPECTATIONS]
    assert keys.count(VALUE_COVERAGE) == 1
    assert keys.count(VALUE_TARGET_DRIFT) == 1

    선언 = {기대.key: 기대 for 기대 in EXPECTATIONS}
    assert 선언[VALUE_COVERAGE].severity == "normal"
    assert 선언[VALUE_TARGET_DRIFT].severity == "normal"
    # 사업장마다 위반 하나다. 한 사업장의 위반이 다른 사업장의 새 위반을 가리지 않는다.
    assert 선언[VALUE_COVERAGE].key_columns == ("registered_business_id",)
    assert all(
        선언[key].what and 선언[key].impact
        for key in (VALUE_COVERAGE, VALUE_TARGET_DRIFT)
    )


def test_질의의_이름_붙은_자리표는_선언한_인자와_같다() -> None:
    for key in (VALUE_COVERAGE, VALUE_TARGET_DRIFT):
        기대 = next(item for item in EXPECTATIONS if item.key == key)
        자리표 = set(re.findall(r"%\((\w+)\)s", 기대.sql))
        assert 자리표 == set(기대.parameters)
        # 이름 없는 `%s`는 이름 붙은 인자와 섞이면 psycopg가 거부한다.
        assert re.search(r"%s(?!\w)", 기대.sql.replace("%(", "")) is None


def test_등록_사업장을_업체로_잇는_문장은_값_대상_view와_같다() -> None:
    """감시는 view를 믿지 않고 다시 세지만, 세는 규칙(ADR 0118)은 같아야 한다. 다르면 drift가 늘 열린다."""
    view = _latest_view_sql()

    # 체계 이름은 인자로 들어가므로 view의 리터럴과 맞대려면 자리표를 그 값으로 채운다.
    감시 = REGISTERED_BUSINESS_CTES.replace(
        "%(business_number_scheme)s", f"'{BUSINESS_NUMBER.namespace}'"
    )
    assert _lateral(감시) == _lateral(view)
    for 조건 in (
        "registration.revoked_at is null",
        "party.supplier_party_count = 1",
        "pass.canceled_at is null",
        "pass.starts_at <= now()",
        "pass.ends_at > now()",
        "greatest(",
    ):
        assert 조건 in _flat(view)
        assert 조건 in _flat(REGISTERED_BUSINESS_CTES)
