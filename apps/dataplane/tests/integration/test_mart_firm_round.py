"""업체 조회 mart 둘(이력·목록)이 실제 PostgreSQL에서 회차 요약과 같은 낙찰자를 내고 공고 단위로 한 번 세는지 확인한다.

회차 요약 시험(`test_mart_org_round_summary.py`)과 같은 명단 고정본을 투영한다. DB는 session 하나를 공유하므로 단언은 이 시험이
만든 공고로 좁힌다.
"""

from __future__ import annotations

from datetime import timedelta

from eatbid.mart.firm_directory import fill_firm_directory
from eatbid.mart.firm_round_entry import fill_firm_round_entry
from eatbid.mart.org_round_summary import fill_org_round_summary
from eatbid.mart.reaper import reap_expired_builds
from eatbid.pipeline.project import project_publication

from .conftest import PipelineServices
from .mart_support import (
    MART_COMPUTED_AT,
    build_mart,
    create_source_release,
    fetch_all,
    mart_plan,
)
from .test_normalize_validate import BUILD_SHA
from .test_project import ACTIVATED_AT
from .test_project_v2 import ROSTER_FIXTURE, publish_v2_observation


def _publish_roster(services: PipelineServices) -> tuple[int, object]:
    publication_id, external_bid_id = publish_v2_observation(
        services, ROSTER_FIXTURE.read_bytes()
    )
    project_publication(
        publication_id=publication_id,
        projector_version=BUILD_SHA,
        activated_at=ACTIVATED_AT,
        repository=services.projection_repository,
    )
    ((attempt_id, opened_at),) = fetch_all(
        services,
        """
        select attempt.auction_attempt_id, max(revision.opened_at)
          from core.auction_attempt as attempt
          join core.auction_revision as revision on revision.auction_attempt_id = attempt.auction_attempt_id
         where attempt.external_bid_id = %s
         group by attempt.auction_attempt_id
        """,
        (external_bid_id,),
    )
    return int(attempt_id), opened_at


def test_업체_이력은_명단의_업체마다_한_줄이고_회차_요약과_같은_낙찰자를_낸다(
    pipeline_services: PipelineServices,
) -> None:
    attempt_id, opened_at = _publish_roster(pipeline_services)
    release = create_source_release(pipeline_services)
    as_of = opened_at + timedelta(days=1)
    summary_build, _ = build_mart(
        pipeline_services, mart_plan(release, as_of=as_of), fill_org_round_summary
    )
    entry_build, entry_rows = build_mart(
        pipeline_services,
        mart_plan(release, mart_name="firm_round_entry", as_of=as_of),
        fill_firm_round_entry,
    )

    roster_parties = fetch_all(
        pipeline_services,
        """
        select count(distinct submission.supplier_party_id)
          from core.bid_submission as submission
          join core.auction_revision as revision on revision.auction_revision_id = submission.auction_revision_id
         where revision.auction_attempt_id = %s
           and revision.auction_revision_id = (
             select r.auction_revision_id from core.auction_revision r
              where r.auction_attempt_id = %s
              order by r.observation_id desc, r.auction_revision_id desc limit 1)
        """,
        (attempt_id, attempt_id),
    )[0][0]
    entries = fetch_all(
        pipeline_services,
        """
        select supplier_party_id, outcome, winner_supplier_party_id, base_relative_rate,
               awarded_base_relative_rate, observed_roster_size
          from mart.firm_round_entry
         where build_id = %s and auction_attempt_id = %s
        """,
        (entry_build, attempt_id),
    )
    assert entry_rows >= len(entries) > 0
    # 공고·업체 한 쌍은 한 줄이다. 개정본마다 다시 쌓인 투찰 행으로 부풀지 않는다.
    assert len(entries) == roster_parties

    ((summary_winner, summary_awarded_rate),) = fetch_all(
        pipeline_services,
        "select winner_supplier_party_id, awarded_bid_rate from mart.org_round_summary "
        "where build_id = %s and auction_attempt_id = %s",
        (summary_build, attempt_id),
    )
    assert summary_winner is not None
    assert {row[2] for row in entries} == {summary_winner}
    assert {row[4] for row in entries} == {summary_awarded_rate}
    awarded = [row for row in entries if row[1] == "awarded"]
    assert [row[0] for row in awarded] == [summary_winner]
    # 낙찰 업체 자신의 값은 낙찰 값과 같은 축(기초금액 대비 %)이다.
    assert awarded[0][3] == summary_awarded_rate
    assert {row[1] for row in entries} <= {
        "awarded",
        "above_floor",
        "below_floor",
        "unknown",
    }


def test_업체_이력_창은_as_of에서_24달_전까지이고_그_밖의_공고는_줄이_없다(
    pipeline_services: PipelineServices,
) -> None:
    attempt_id, opened_at = _publish_roster(pipeline_services)
    release = create_source_release(pipeline_services)
    entry_build, _ = build_mart(
        pipeline_services,
        mart_plan(
            release,
            mart_name="firm_round_entry",
            as_of=opened_at + timedelta(days=24 * 31 + 1),
        ),
        fill_firm_round_entry,
    )

    assert (
        fetch_all(
            pipeline_services,
            "select count(*) from mart.firm_round_entry where build_id = %s and auction_attempt_id = %s",
            (entry_build, attempt_id),
        )[0][0]
        == 0
    )


def test_업체_목록은_활성_이력_build에서_최근_12달_숫자를_세고_그_build를_남긴다(
    pipeline_services: PipelineServices,
) -> None:
    attempt_id, opened_at = _publish_roster(pipeline_services)
    release = create_source_release(pipeline_services)
    as_of = opened_at + timedelta(days=1)
    entry_build, _ = build_mart(
        pipeline_services,
        mart_plan(release, mart_name="firm_round_entry", as_of=as_of),
        fill_firm_round_entry,
    )
    directory_build, directory_rows = build_mart(
        pipeline_services,
        mart_plan(release, mart_name="firm_directory", as_of=as_of),
        fill_firm_directory,
    )

    # 관측한 모든 업체가 한 줄이다.
    party_count = fetch_all(
        pipeline_services, "select count(*) from core.supplier_party"
    )[0][0]
    assert directory_rows == party_count

    rows = fetch_all(
        pipeline_services,
        """
        select directory.supplier_party_id, directory.entry_build_id, directory.recent_entry_count,
               directory.recent_award_count, directory.latest_label, directory.last_opened_at,
               (select count(*) from mart.firm_round_entry e
                 where e.build_id = %s and e.supplier_party_id = directory.supplier_party_id
                   and e.opened_at >= %s::timestamptz - interval '12 months'),
               (select count(*) from mart.firm_round_entry e
                 where e.build_id = %s and e.supplier_party_id = directory.supplier_party_id
                   and e.opened_at >= %s::timestamptz - interval '12 months'
                   and e.outcome = 'awarded')
          from mart.firm_directory as directory
         where directory.build_id = %s
           and directory.supplier_party_id in (
             select supplier_party_id from mart.firm_round_entry
              where build_id = %s and auction_attempt_id = %s)
        """,
        (
            entry_build,
            as_of,
            entry_build,
            as_of,
            directory_build,
            entry_build,
            attempt_id,
        ),
    )
    assert rows
    for (
        _party,
        lineage,
        recent_entries,
        recent_awards,
        label,
        last_opened,
        entries,
        awards,
    ) in rows:
        assert lineage == entry_build
        # 목록의 12달 숫자는 같은 이력 build를 같은 as_of 창으로 센 것과 같다.
        assert (recent_entries, recent_awards) == (entries, awards)
        assert label is not None
        assert last_opened is not None and last_opened >= opened_at


def test_예정가격을_모르는_회차는_하한_위_아래를_가르지_않고_회차_요약처럼_모름으로_둔다(
    pipeline_services: PipelineServices,
) -> None:
    attempt_id, opened_at = _publish_roster(pipeline_services)
    # core의 예정가격은 null 아니면 양수다. 추첨 전 공고처럼 예정가격을 관측하지 못한 개정본을 만든다.
    fetch_all(
        pipeline_services,
        """
        update core.auction_revision set planned_amount = null
         where auction_attempt_id = %s
        returning auction_revision_id
        """,
        (attempt_id,),
    )
    pipeline_services.connection.commit()
    release = create_source_release(pipeline_services)
    as_of = opened_at + timedelta(days=1)
    summary_build, _ = build_mart(
        pipeline_services, mart_plan(release, as_of=as_of), fill_org_round_summary
    )
    entry_build, _ = build_mart(
        pipeline_services,
        mart_plan(release, mart_name="firm_round_entry", as_of=as_of),
        fill_firm_round_entry,
    )

    ((below_count, floor_rate),) = fetch_all(
        pipeline_services,
        "select below_day_floor_count, floor_rate from mart.org_round_summary "
        "where build_id = %s and auction_attempt_id = %s",
        (summary_build, attempt_id),
    )
    outcomes = {
        row[0]
        for row in fetch_all(
            pipeline_services,
            "select outcome from mart.firm_round_entry where build_id = %s and auction_attempt_id = %s",
            (entry_build, attempt_id),
        )
    }
    # 하한율은 관측했다 — 예정가격 하나만 빠진 경우를 시험한다.
    assert floor_rate is not None
    assert below_count is None
    assert outcomes and not outcomes & {"above_floor", "below_floor"}
    assert "unknown" in outcomes


def test_목록이_실패한_밤에도_활성_목록이_센_이력_build는_회수하지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    _, opened_at = _publish_roster(pipeline_services)
    release = create_source_release(pipeline_services)
    as_of = opened_at + timedelta(days=1)
    old_entry, old_rows = build_mart(
        pipeline_services,
        mart_plan(
            release, mart_name="firm_round_entry", calc_version="firm-r1", as_of=as_of
        ),
        fill_firm_round_entry,
    )
    build_mart(
        pipeline_services,
        mart_plan(
            release, mart_name="firm_directory", calc_version="firm-r1", as_of=as_of
        ),
        fill_firm_directory,
    )
    # 다음 밤: 이력은 활성이 되고 목록은 실패해 옛 목록이 옛 이력 build를 계속 가리킨다.
    new_entry, _ = build_mart(
        pipeline_services,
        mart_plan(
            release, mart_name="firm_round_entry", calc_version="firm-r2", as_of=as_of
        ),
        fill_firm_round_entry,
    )
    reap_at = MART_COMPUTED_AT + timedelta(days=8)

    first = reap_expired_builds(pipeline_services.connection, as_of=reap_at)

    assert old_entry not in {item.build_id for item in first.reaped}
    assert _entry_rows(pipeline_services, old_entry) == old_rows

    # 목록이 새 이력 build로 다시 서면 옛 이력 build는 다음 회수에 지워진다.
    build_mart(
        pipeline_services,
        mart_plan(
            release, mart_name="firm_directory", calc_version="firm-r2", as_of=as_of
        ),
        fill_firm_directory,
    )
    second = reap_expired_builds(pipeline_services.connection, as_of=reap_at)

    assert old_entry in {item.build_id for item in second.reaped}
    assert _entry_rows(pipeline_services, old_entry) == 0
    assert _entry_rows(pipeline_services, new_entry) > 0


def _entry_rows(services: PipelineServices, build_id: int) -> int:
    ((count,),) = fetch_all(
        services,
        "select count(*) from mart.firm_round_entry where build_id = %s",
        (build_id,),
    )
    return int(count)


def test_마지막_투찰의_상호_칸이_비어도_상호가_적힌_가장_최근_줄로_이름을_남긴다(
    pipeline_services: PipelineServices,
) -> None:
    first_attempt, opened_at = _publish_roster(pipeline_services)
    second_attempt, _ = _publish_roster(pipeline_services)
    ((party, label),) = fetch_all(
        pipeline_services,
        """
        select submission.supplier_party_id, btrim(submission.supplier_label)
          from core.bid_submission as submission
          join core.auction_revision as revision on revision.auction_revision_id = submission.auction_revision_id
         where revision.auction_attempt_id = %s and nullif(btrim(submission.supplier_label), '') is not null
         order by submission.roster_ordinal
         limit 1
        """,
        (first_attempt,),
    )
    # 뒤에 관측한 명단에서만 이 업체의 상호 칸이 빈다. 같은 고정본이라 같은 업체가 뒤 명단에도 있어야 시험이 뜻을 가진다.
    blanked = fetch_all(
        pipeline_services,
        """
        update core.bid_submission as submission set supplier_label = null
          from core.auction_revision as revision
         where revision.auction_revision_id = submission.auction_revision_id
           and revision.auction_attempt_id = %s and submission.supplier_party_id = %s
        returning submission.supplier_party_id
        """,
        (second_attempt, party),
    )
    assert blanked
    pipeline_services.connection.commit()
    release = create_source_release(pipeline_services)
    as_of = opened_at + timedelta(days=1)
    build_mart(
        pipeline_services,
        mart_plan(release, mart_name="firm_round_entry", as_of=as_of),
        fill_firm_round_entry,
    )
    directory_build, _ = build_mart(
        pipeline_services,
        mart_plan(release, mart_name="firm_directory", as_of=as_of),
        fill_firm_directory,
    )

    ((latest_label, previous_label),) = fetch_all(
        pipeline_services,
        "select latest_label, previous_label from mart.firm_directory where build_id = %s and supplier_party_id = %s",
        (directory_build, party),
    )
    assert latest_label == label
    # 같은 상호만 관측했으므로 이전 상호는 없다. 빈 칸을 "다른 상호"로 세지 않는다.
    assert previous_label is None
