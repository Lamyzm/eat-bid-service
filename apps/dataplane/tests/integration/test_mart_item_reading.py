"""품목 칸이 빈 공고의 품목이 두 mart의 읽기 표에 어떻게 앉는지 실제 PostgreSQL에서 확인한다(ADR 0138).

무엇을 어떻게 읽는지는 단위 시험이 본다. 여기는 어느 줄에 붙는지, eaT 품목 다리표를 건드리지 않는지, 모르는 낱말의 수,
읽은 낱말 표가 build에 남는지, build를 회수할 때 함께 지워지는지다. 기관 이름과 공고 제목은 지어냈다.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import uuid4

from eatbid.core.item_words import ITEM_WORDS_VERSION
from eatbid.mart.open_auction_snapshot import open_auction_snapshot_filler
from eatbid.mart.org_round_summary import fill_org_round_summary
from eatbid.mart.postgres_repository import PsycopgMartBuildRepository
from eatbid.mart.reaper import reap_expired_builds

from .conftest import MigratedDatabase, PipelineServices
from .mart_seed import seed_evidence, seed_organization, seed_round
from .mart_support import (
    MART_COMPUTED_AT,
    build_mart,
    create_source_release,
    fetch_all,
    mart_plan,
)
from .test_mart_open_auction import _item_rows, _plan, _seed_list_observation

type Reading = tuple[str, str, str, str]


def _snapshot_readings(services: PipelineServices, build_id: int) -> dict[str, set[Reading]]:
    """공고 번호 → `(품목, 출처, 확실성, 읽은 낱말)`이다. 읽은 것이 없는 공고는 키가 없다."""
    return _by_bid(
        fetch_all(
            services,
            """
            select attempt.external_bid_id, value.code, reading.source, reading.certainty, reading.word
              from mart.open_auction_snapshot as snapshot
              join core.auction_attempt as attempt using (auction_attempt_id)
              join mart.open_auction_snapshot_item_reading as reading using (open_auction_snapshot_id)
              join core.code_value as value on value.code_value_id = reading.item_code_value_id
             where snapshot.build_id = %s
            """,
            (build_id,),
        )
    )


def _summary_readings(services: PipelineServices, build_id: int) -> dict[str, set[Reading]]:
    return _by_bid(
        fetch_all(
            services,
            """
            select attempt.external_bid_id, value.code, reading.source, reading.certainty, reading.word
              from mart.org_round_summary_item_reading as reading
              join core.auction_attempt as attempt using (auction_attempt_id)
              join core.code_value as value on value.code_value_id = reading.item_code_value_id
             where reading.build_id = %s
            """,
            (build_id,),
        )
    )


def _by_bid(rows: list[tuple]) -> dict[str, set[Reading]]:
    out: dict[str, set[Reading]] = {}
    for bid_id, *reading in rows:
        out.setdefault(str(bid_id), set()).add(tuple(reading))
    return out


def _word_gap(services: PipelineServices, build_id: int) -> dict[tuple[str, str], int]:
    rows = fetch_all(
        services,
        "select scheme_namespace, fragment, row_count from mart.build_vocabulary_gap where build_id = %s",
        (build_id,),
    )
    return {(namespace, fragment): count for namespace, fragment, count in rows}


def _words_version(services: PipelineServices, build_id: int) -> str | None:
    """이 build의 글을 읽은 낱말 표다. `None`이면 화면은 그 build를 "아직 읽지 않음"으로 읽는다."""
    rows = fetch_all(
        services, "select words_version from mart.build_item_words where build_id = %s", (build_id,)
    )
    return rows[0][0] if rows else None


def _seed_notice(services: PipelineServices, *, title: str, item_label: str | None = None) -> str:
    bid_id = str(uuid4().int)[:12]
    seed_round(
        services,
        seed_evidence(services),
        organization_id=seed_organization(services, f"합성 기관 {bid_id}"),
        opened_at=datetime(2026, 3, 6, 1, 30, tzinfo=UTC),
        awarded_rate=None,
        floor_rate=Decimal("90.000"),
        external_bid_id=bid_id,
        item_label=item_label,
        title=title,
    )
    return bid_id


def test_스냅샷은_품목_칸이_빈_공고만_읽고_eaT_품목_다리표를_건드리지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    title = _seed_notice(pipeline_services, title="가온중학교 3월 축산물 구매")
    unread = _seed_notice(pipeline_services, title="가온중학교 꿀단지 구매")
    old_word = _seed_notice(
        pipeline_services, title="가온중학교 3월 수산물 구매", item_label="농산물 , 축산물"
    )
    official = _seed_notice(
        pipeline_services, title="가온중학교 3월 수산물 구매", item_label="농산물 , 육류"
    )
    source_release_id = create_source_release(pipeline_services)
    for bid_id in (title, unread, old_word, official):
        _seed_list_observation(pipeline_services, source_release_id, bid_id=bid_id)

    build_id, _ = build_mart(
        pipeline_services,
        _plan(pipeline_services, source_release_id),
        open_auction_snapshot_filler(pipeline_services.store),
    )

    assert _snapshot_readings(pipeline_services, build_id) == {
        title: {
            ("육류", "title", "named", "축산물"),
            ("가금류", "title", "possible", "축산물"),
        },
        old_word: {
            ("육류", "item-field", "named", "축산물"),
            ("가금류", "item-field", "possible", "축산물"),
        },
    }
    # 읽어 낸 품목은 eaT 품목 다리표에 들어가지 않는다. 들어가면 자리 배정과 K2가 eaT 품목으로 읽는다.
    assert _item_rows(pipeline_services, build_id) == {
        old_word: ("농산물",),
        official: ("농산물", "육류"),
    }
    gap = _word_gap(pipeline_services, build_id)
    # 못 읽은 낱말은 낱말 표의 빈틈으로, 품목 칸의 옛 낱말은 지금처럼 eaT 어휘의 빈틈으로 따로 센다(#390).
    assert gap[("eatbid:item-words", "꿀단지")] == 1
    assert gap[("eatbid:auction-item", "축산물")] == 1
    assert _words_version(pipeline_services, build_id) == ITEM_WORDS_VERSION


def test_읽어_낸_품목이_하나도_없어도_글을_읽은_build임을_남긴다(
    pipeline_services: PipelineServices,
) -> None:
    # 회차 요약은 DB의 모든 회차를 담아 다른 시험의 공고가 섞인다. 스냅샷은 자기 release의 목록만 담으므로 0건인 build를 만들 수 있다.
    unread = _seed_notice(pipeline_services, title="가온중학교 꿀단지 구매")
    source_release_id = create_source_release(pipeline_services)
    _seed_list_observation(pipeline_services, source_release_id, bid_id=unread)
    build_id, _ = build_mart(
        pipeline_services,
        _plan(pipeline_services, source_release_id),
        open_auction_snapshot_filler(pipeline_services.store),
    )

    assert _snapshot_readings(pipeline_services, build_id) == {}
    assert _words_version(pipeline_services, build_id) == ITEM_WORDS_VERSION


def test_같은_release로_다시_만든_build도_읽은_품목이_같고_줄을_지우면_읽은_품목도_지워진다(
    pipeline_services: PipelineServices,
) -> None:
    bid_id = _seed_notice(pipeline_services, title="가온중학교 3월 김치류 구매")
    plan = mart_plan(create_source_release(pipeline_services))
    first_build, _ = build_mart(pipeline_services, plan, fill_org_round_summary)
    first = _summary_readings(pipeline_services, first_build)
    second_build, _ = build_mart(
        pipeline_services, replace(plan, calc_version="mart-r1-again"), fill_org_round_summary
    )

    assert first[bid_id] == {("김치류", "title", "named", "김치류")}
    assert _summary_readings(pipeline_services, second_build) == first

    # 회수(`mart.reaper`)는 build 줄만 지운다. 읽은 품목은 FK cascade로 따라 지워져야 한다.
    with pipeline_services.connection.cursor() as cursor:
        cursor.execute("delete from mart.org_round_summary where build_id = %s", (first_build,))
    pipeline_services.connection.commit()
    assert _summary_readings(pipeline_services, first_build) == {}
    assert _summary_readings(pipeline_services, second_build) == first


def test_채운_뒤에_실패한_build도_같은_입력으로_다시_열_수_있다(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    """모르는 낱말이나 읽은 낱말 표 줄이 남으면 그 FK가 실패한 build의 삭제를 막아, 새 발행이 올 때까지 재시도가 계속 실패한다."""
    _seed_notice(pipeline_services, title="가온중학교 꿀단지 구매")
    plan = mart_plan(create_source_release(pipeline_services))
    repository = PsycopgMartBuildRepository(
        pipeline_services.connection,
        migrated_db.connect,
        {"org_round_summary": fill_org_round_summary},
    )
    failed = repository.open_build(plan)
    repository.fill_build(plan, failed.build_id)
    assert ("eatbid:item-words", "꿀단지") in _word_gap(pipeline_services, failed.build_id)
    assert _words_version(pipeline_services, failed.build_id) == ITEM_WORDS_VERSION
    repository.fail_build(failed.build_id, "CONFIGURATION")

    reopened = repository.open_build(plan)

    assert reopened.status == "building"
    assert reopened.build_id != failed.build_id
    assert _word_gap(pipeline_services, failed.build_id) == {}
    assert _words_version(pipeline_services, failed.build_id) is None


def test_회수한_build는_모르는_낱말과_읽은_낱말_표도_남기지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    _seed_notice(pipeline_services, title="가온중학교 꿀단지 구매")
    plan = mart_plan(create_source_release(pipeline_services))
    previous, _ = build_mart(pipeline_services, plan, fill_org_round_summary)
    latest, _ = build_mart(
        pipeline_services, replace(plan, calc_version="mart-r1-again"), fill_org_round_summary
    )

    # `build_mart`는 물린 build를 7일 보존으로 둔다.
    reap_expired_builds(pipeline_services.connection, as_of=MART_COMPUTED_AT + timedelta(days=8))

    assert _word_gap(pipeline_services, previous) == {}
    assert _words_version(pipeline_services, previous) is None
    assert ("eatbid:item-words", "꿀단지") in _word_gap(pipeline_services, latest)
