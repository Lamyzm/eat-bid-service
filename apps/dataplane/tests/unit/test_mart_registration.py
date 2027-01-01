"""mart 이름을 적는 다섯 자리(`martNames`, `mart.build` 이름 CHECK, `MartName`, `RETENTION`, `MART_TABLES`)가 맞물리는지 DB 없이 확인한다.

한 자리라도 빠지면 실패가 늦게, 다른 곳에서 난다. CHECK에 없으면 build 개시가 운영에서 끊기고, `MART_TABLES`에 없으면 재개가
KeyError로, `RETENTION`에 없으면 물린 build가 기본 보존(1일)으로 조용히 쌓인다.
"""

from __future__ import annotations

import re
from pathlib import Path

from eatbid.mart.build_marts import (
    BUILDER_PENDING_MARTS,
    FIRM_MARTS,
    HISTORY_MARTS,
    OPEN_AUCTION_MARTS,
)
from eatbid.mart.models import DEFAULT_REGION_SCHEME, MART_NAMES, region_scheme_for
from eatbid.mart.postgres_repository import (
    _MART_COMPANION_DELETES,
    MART_TABLES,
    RETENTION,
)
from eatbid.mart.reaper import REAP_TARGETS
from eatbid.source.eat.code_schemes import ELIGIBILITY_AREA

BUILD_SCHEMA = (
    Path(__file__).parents[4]
    / "packages"
    / "db"
    / "src"
    / "schema"
    / "mart"
    / "build.ts"
)
# 자기 저장소가 build를 여닫아 일반 빌드 흐름(`MartName`)에 들지 않는 mart다. 학습 맞춤·재생 성적이 그렇다.
SELF_MANAGED = {"learned_pick_model", "learned_pick_value", "value_model_score"}


def _schema_text() -> str:
    return BUILD_SCHEMA.read_text(encoding="utf-8")


def _drizzle_mart_names() -> list[str]:
    match = re.search(
        r"export const martNames = \[(.*?)\] as const;", _schema_text(), re.DOTALL
    )
    assert match is not None, "martNames 배열을 찾지 못했다"
    return re.findall(r'^\s*"([a-z_]+)",', match.group(1), re.MULTILINE)


def _check_mart_names() -> list[str]:
    match = re.search(
        r'"mart_build_name_allowed",\s*sql`\$\{table\.martName\} in \((.*?)\)`',
        _schema_text(),
        re.DOTALL,
    )
    assert match is not None, "mart_build_name_allowed CHECK를 찾지 못했다"
    return re.findall(r"'([a-z_]+)'", match.group(1))


def test_build_원장의_mart_이름_목록과_이름_CHECK가_같은_글이다() -> None:
    assert _drizzle_mart_names() == _check_mart_names()


def test_자기_관리_mart만_dataplane_이름에서_빠진다() -> None:
    assert set(_drizzle_mart_names()) - set(MART_NAMES) == SELF_MANAGED


def test_mart_이름마다_주_표와_보존_기간과_회수_대상이_있다() -> None:
    assert set(MART_TABLES) == set(MART_NAMES)
    assert set(RETENTION) == set(MART_NAMES)
    reaped = {target.mart_name for target in REAP_TARGETS}
    assert set(MART_NAMES) <= reaped
    for name, table in MART_TABLES.items():
        # 회수가 주 표를 빠뜨리면 물린 build의 행이 영영 남는다.
        assert table.removeprefix("mart.") in {
            target.table for target in REAP_TARGETS if target.mart_name == name
        }


def test_한_build가_함께_채우는_표는_회수할_때와_재개할_때_모두_지운다() -> None:
    # 한쪽에만 있으면 재개한 build가 같은 줄을 다시 넣다 끊기거나, 물린 build의 합계가 영영 남는다.
    companions = {
        (target.mart_name, target.table)
        for target in REAP_TARGETS
        if target.mart_name in MART_TABLES
        and MART_TABLES[target.mart_name] != f"mart.{target.table}"
    }
    deleted = {
        (name, statement.split("mart.")[1].split(" ")[0])
        for name, statements in _MART_COMPANION_DELETES.items()
        for statement in statements
    }
    assert companions == deleted
    assert ("firm_round_entry", "firm_period_summary") in companions


def test_빌더가_없는_mart는_예약이_만들지_않는다() -> None:
    assert not set(BUILDER_PENDING_MARTS) & set(HISTORY_MARTS)
    assert not set(BUILDER_PENDING_MARTS) & set(OPEN_AUCTION_MARTS)
    assert set(BUILDER_PENDING_MARTS) <= set(MART_NAMES)


def test_참가제한지역_mart는_명령이_고른_지역_체계와_상관없이_참가제한지역_체계로_build한다() -> None:
    # 예약은 `--region-scheme` 기본값(공고지역)을 모든 mart에 넘긴다. 이 mart가 그것을 받으면 한 build에 다른 체계를
    # 선언하고, 빌더의 체계 조인이 아무 줄도 고르지 않는다.
    assert (
        region_scheme_for("eligibility_round", DEFAULT_REGION_SCHEME)
        == ELIGIBILITY_AREA.namespace
    )
    assert region_scheme_for("org_round_summary", DEFAULT_REGION_SCHEME) == DEFAULT_REGION_SCHEME
    assert "eligibility_round" in HISTORY_MARTS


def test_업체_회차_mart는_다섯_자리에_등록되고_밤_예약만_만든다() -> None:
    assert "firm_round_entry" in MART_NAMES
    assert MART_TABLES["firm_round_entry"] == "mart.firm_round_entry"
    assert FIRM_MARTS == ("firm_round_entry",)
    # 과거 기록 예약(하루 네 번)과 발행 DAG의 스냅샷 어느 쪽에도 들지 않는다(ADR 0099 결정 3).
    assert not set(FIRM_MARTS) & set(HISTORY_MARTS)
    assert not set(FIRM_MARTS) & set(OPEN_AUCTION_MARTS)
