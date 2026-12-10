"""검증 뒤 멈춘 publication을 재처리 후보 질의와 감시 기대가 실제 스키마에서 같은 기준으로 보는지 고정한다(EAT-296)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from psycopg import Cursor
from psycopg.rows import DictRow, dict_row

from eatbid.composition import _REPLAY_CANDIDATES_SQL, replay_candidate_parameters
from eatbid.monitoring.expectations import EXPECTATIONS

from .conftest import MigratedDatabase

# 다른 테스트가 같은 session DB를 보므로 겹치지 않는 먼 과거의 이레 창을 쓴다(daily-reconcile 모양).
WINDOW_START = "19980916"
WINDOW_END = "19980922"
# 같은 공고를 다른 창으로 받은 수집. 운영에서 이레 창의 공고는 poll-open·다음 날 대조가 다른 창으로 채운다.
OTHER_WINDOW = ("19980901", "19980930")


@dataclass(frozen=True)
class _멈춘_창:
    release_id: UUID
    publication_id: UUID
    observation_id: int
    validated_at: datetime
    bid_id: str


def _해시() -> str:
    return uuid4().hex + uuid4().hex


def _멈춘_발행을_심는다(
    cursor: Cursor[DictRow],
    *,
    validated_at: datetime,
    status: str = "validated",
    progressed_at: datetime | None = None,
    bid_id: str | None = None,
    window: tuple[str, str] = (WINDOW_START, WINDOW_END),
) -> _멈춘_창:
    """봉인된 release 하나, 목록·상세 요청 단위, 관측 하나, 그리고 project 전에 멈춘 publication을 만든다.

    상세 관측에 revision이 없으므로 창은 미완결이다. 운영에서 멈춘 두 창과 같은 모양이다.
    """
    run_id = uuid4()
    release_id = uuid4()
    publication_id = uuid4()
    cursor.execute(
        """
        insert into ingest.run (run_id, mode, status, build_sha, parser_version, started_at,
                                expected_count, captured_count, published_count)
        values (%s, 'daily-reconcile', 'validated', %s, 'eat-v3', %s, 1, 1, 0)
        """,
        (run_id, "a" * 40, validated_at - timedelta(hours=1)),
    )
    cursor.execute(
        """
        insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
        values (%s, 'eat', %s, 'planned', %s)
        """,
        (release_id, f"stalled-validated-{release_id}", validated_at),
    )
    cursor.execute(
        """
        insert into ingest.source_release_dataset (
            source_release_id, endpoint, dataset, record_type, parser_version,
            schema_fingerprint, expected_count, observed_count, normalized_count,
            quarantined_count, required
        ) values (%s, 'bid-detail', 'eat-bid-detail', 'auction.v1', 'eat-v3', %s, 1, 1, 1, 0, true)
        """,
        (release_id, _해시()),
    )
    cursor.execute(
        "insert into ingest.source_release_run (source_release_id, run_id) values (%s, %s)",
        (release_id, run_id),
    )
    cursor.execute(
        """
        insert into ingest.request_unit (run_id, source, endpoint, request_params, request_params_hash,
                                         expected_count, observed_count, status)
        values (%s, 'eat', 'bid-list', %s::jsonb, %s, 1, 1, 'captured')
        """,
        (
            run_id,
            f'{{"P_BID_BGNG_DT": "{window[0]}", "P_BID_END_DT": "{window[1]}"}}',
            _해시(),
        ),
    )
    bid_id = bid_id or uuid4().hex[:10]
    detail_params = f'{{"ELCTRN_BID_ID": "{bid_id}"}}'
    cursor.execute(
        """
        insert into ingest.request_unit (run_id, source, endpoint, request_params, request_params_hash,
                                         expected_count, observed_count, status)
        values (%s, 'eat', 'bid-detail', %s::jsonb, %s, 1, 1, 'captured')
        returning request_unit_id
        """,
        (run_id, detail_params, _해시()),
    )
    unit = cursor.fetchone()
    assert unit is not None
    blob_sha = _해시()
    cursor.execute(
        """
        insert into ingest.raw_blob (content_sha256, object_key, byte_length, content_type,
                                     content_encoding, stored_at)
        values (%s, %s, 1, 'application/xml', 'identity', now())
        """,
        (blob_sha, f"test/stalled-validated/{release_id}"),
    )
    cursor.execute(
        """
        insert into ingest.raw_observation (run_id, request_unit_id, source, endpoint, request_params,
                                            fetched_at, http_status, content_sha256)
        values (%s, %s, 'eat', 'bid-detail', %s::jsonb, now(), 200, %s)
        returning observation_id
        """,
        (run_id, unit["request_unit_id"], detail_params, blob_sha),
    )
    observation = cursor.fetchone()
    assert observation is not None
    observation_id = int(observation["observation_id"])
    cursor.execute(
        """
        insert into ingest.source_release_observation (source_release_id, observation_id)
        values (%s, %s)
        """,
        (release_id, observation_id),
    )
    # 봉인은 planned에서만 넘어갈 수 있다. 상태 전이 trigger가 강제하므로 실행 경로와 같은 순서를 밟는다.
    cursor.execute(
        """
        update ingest.source_release
           set status = 'sealed', manifest_sha256 = %s, sealed_at = %s
         where source_release_id = %s
        """,
        (_해시(), validated_at, release_id),
    )
    cursor.execute(
        """
        insert into ingest.publication (publication_id, run_id, status, validated_at,
                                        expected_count, normalized_count, published_count,
                                        projection_progressed_at)
        values (%s, %s, %s, %s, 1, 1, 0, %s)
        """,
        (publication_id, run_id, status, validated_at, progressed_at),
    )
    return _멈춘_창(release_id, publication_id, observation_id, validated_at, bid_id)


def _replay를_남긴다(
    cursor: Cursor[DictRow], 창: _멈춘_창, *, started_at: datetime
) -> None:
    """replay run은 source_release_run에 매이지 않는다(운영 replay 44건 전부). 관측 매니페스트로만 잇는다."""
    run_id = uuid4()
    cursor.execute(
        """
        insert into ingest.run (run_id, mode, status, build_sha, parser_version, started_at,
                                expected_count, captured_count, published_count)
        values (%s, 'replay', 'running', %s, 'eat-v3', %s, 1, 0, 0)
        """,
        (run_id, "b" * 40, started_at),
    )
    cursor.execute(
        "insert into ingest.replay_input (run_id, observation_id) values (%s, %s)",
        (run_id, 창.observation_id),
    )


def _후보(
    cursor: Cursor[DictRow], 창: _멈춘_창, *, as_of: datetime
) -> list[dict[str, object]]:
    cursor.execute(_REPLAY_CANDIDATES_SQL, replay_candidate_parameters(as_of))
    return [
        dict(row)
        for row in cursor.fetchall()
        if row["source_release_id"] == 창.release_id
    ]


def test_여섯_시간_넘게_validated인_미완결_창은_stalled_후보가_되고_replay_시각을_함께_낸다(
    migrated_db: MigratedDatabase,
) -> None:
    기준 = datetime(2026, 9, 29, 3, 0, tzinfo=UTC)
    with (
        migrated_db.connect() as connection,
        connection.cursor(row_factory=dict_row) as cursor,
    ):
        try:
            창 = _멈춘_발행을_심는다(cursor, validated_at=기준 - timedelta(hours=7))

            후보 = _후보(cursor, 창, as_of=기준)
            assert [(row["publication_id"], row["state"]) for row in 후보] == [
                (창.publication_id, "stalled")
            ]
            assert 후보[0]["validated_at"] == 창.validated_at
            assert 후보[0]["last_replay_started_at"] is None

            # 멈추기 전의 replay는 "멈춘 뒤 다시 시도했다"가 아니다.
            _replay를_남긴다(cursor, 창, started_at=창.validated_at - timedelta(days=1))
            assert _후보(cursor, 창, as_of=기준)[0]["last_replay_started_at"] is None

            뒤의_replay = 창.validated_at + timedelta(hours=2)
            _replay를_남긴다(cursor, 창, started_at=뒤의_replay)
            assert (
                _후보(cursor, 창, as_of=기준)[0]["last_replay_started_at"]
                == 뒤의_replay
            )
        finally:
            connection.rollback()


def test_막_검증된_발행은_아직_멈춘_것으로_보지_않는다(
    migrated_db: MigratedDatabase,
) -> None:
    """한 창의 project는 한 시간 남짓이라 도는 발행을 멈춤으로 오판하면 같은 창을 두 번 발행하게 된다."""
    기준 = datetime(2026, 9, 29, 3, 0, tzinfo=UTC)
    with (
        migrated_db.connect() as connection,
        connection.cursor(row_factory=dict_row) as cursor,
    ):
        try:
            창 = _멈춘_발행을_심는다(cursor, validated_at=기준 - timedelta(hours=1))

            assert _후보(cursor, 창, as_of=기준) == []
        finally:
            connection.rollback()


def test_실패한_발행은_여전히_failed_후보로_나온다(
    migrated_db: MigratedDatabase,
) -> None:
    기준 = datetime(2026, 9, 29, 3, 0, tzinfo=UTC)
    with (
        migrated_db.connect() as connection,
        connection.cursor(row_factory=dict_row) as cursor,
    ):
        try:
            창 = _멈춘_발행을_심는다(
                cursor, validated_at=기준 - timedelta(minutes=5), status="failed"
            )

            후보 = _후보(cursor, 창, as_of=기준)
            assert [(row["publication_id"], row["state"]) for row in 후보] == [
                (창.publication_id, "failed")
            ]
            assert 후보[0]["last_replay_started_at"] is None
        finally:
            connection.rollback()


def test_멈춘_발행_기대는_여섯_시간_넘은_미완결_창만_publication마다_알린다(
    migrated_db: MigratedDatabase,
) -> None:
    기대 = next(
        item for item in EXPECTATIONS if item.key == "stale-validated-publication"
    )
    assert 기대.key_columns == ("publication_id",)
    assert 기대.severity == "normal"
    지금 = datetime.now(UTC)
    with (
        migrated_db.connect() as connection,
        connection.cursor(row_factory=dict_row) as cursor,
    ):
        try:
            멈춘 = _멈춘_발행을_심는다(cursor, validated_at=지금 - timedelta(hours=7))
            막_검증된 = _멈춘_발행을_심는다(
                cursor, validated_at=지금 - timedelta(hours=1)
            )

            cursor.execute(기대.sql, dict(기대.parameters))
            publication_ids = {row["publication_id"] for row in cursor.fetchall()}

            assert str(멈춘.publication_id) in publication_ids
            assert str(막_검증된.publication_id) not in publication_ids
        finally:
            connection.rollback()


def test_반영_중인_발행은_검증_시각이_아니라_마지막_묶음_커밋으로_멈춤을_본다(
    migrated_db: MigratedDatabase,
) -> None:
    """왜: 회차 묶음 반영(ADR 0084 결정 1)에서는 2만 건 창도 검증 뒤 한 시간 가까이 정상으로 반영 중이다. 검증 시각으로
    재면 도는 반영을 멈춤으로 보고, 여섯 시간을 기다리면 끊긴 반영을 늦게 잡는다. 마지막 묶음 커밋이 기준이다."""
    기준 = datetime(2026, 12, 9, 3, 0, tzinfo=UTC)
    with (
        migrated_db.connect() as connection,
        connection.cursor(row_factory=dict_row) as cursor,
    ):
        try:
            도는 = _멈춘_발행을_심는다(
                cursor,
                validated_at=기준 - timedelta(hours=7),
                status="projecting",
                progressed_at=기준 - timedelta(minutes=5),
            )
            끊긴 = _멈춘_발행을_심는다(
                cursor,
                validated_at=기준 - timedelta(hours=2),
                status="projecting",
                progressed_at=기준 - timedelta(hours=1, minutes=5),
            )

            assert _후보(cursor, 도는, as_of=기준) == []
            # 반영 중은 창 완결을 바꾸지 않는다. 버려진 반영 하나가 창을 영원히 미완으로 붙들면 안 되기 때문이다.
            cursor.execute(
                """
                select projecting_publications, is_complete from ingest.backfill_coverage
                 where window_start = %s and window_end = %s
                """,
                (WINDOW_START, WINDOW_END),
            )
            assert cursor.fetchone() == {
                "projecting_publications": 2,
                "is_complete": False,
            }
            후보 = _후보(cursor, 끊긴, as_of=기준)
            assert [(row["publication_id"], row["state"]) for row in 후보] == [
                (끊긴.publication_id, "stalled")
            ]
            assert 후보[0]["validated_at"] == 끊긴.validated_at
        finally:
            connection.rollback()


def test_멈춘_발행_기대는_진행이_끊긴_반영_중_발행도_알린다(
    migrated_db: MigratedDatabase,
) -> None:
    기대 = next(
        item for item in EXPECTATIONS if item.key == "stale-validated-publication"
    )
    지금 = datetime.now(UTC)
    with (
        migrated_db.connect() as connection,
        connection.cursor(row_factory=dict_row) as cursor,
    ):
        try:
            끊긴 = _멈춘_발행을_심는다(
                cursor,
                validated_at=지금 - timedelta(hours=2),
                status="projecting",
                progressed_at=지금 - timedelta(hours=2),
            )
            도는 = _멈춘_발행을_심는다(
                cursor,
                validated_at=지금 - timedelta(hours=7),
                status="projecting",
                progressed_at=지금 - timedelta(minutes=1),
            )

            cursor.execute(기대.sql, dict(기대.parameters))
            publication_ids = {row["publication_id"] for row in cursor.fetchall()}

            assert str(끊긴.publication_id) in publication_ids
            assert str(도는.publication_id) not in publication_ids
        finally:
            connection.rollback()


def _정규화한다(cursor: Cursor[DictRow], 창: _멈춘_창, payload: str) -> int:
    cursor.execute(
        """
        insert into ingest.normalized_record (observation_id, record_type, source_entity_id,
                                              normalized_payload, parser_version, normalized_at)
        values (%s, 'auction.v2', %s, %s::jsonb, 'eat-v3', now())
        returning normalized_record_id
        """,
        (창.observation_id, 창.bid_id, payload),
    )
    record = cursor.fetchone()
    assert record is not None
    return int(record["normalized_record_id"])


def _core에_반영한다(cursor: Cursor[DictRow], 창: _멈춘_창, payload: str) -> None:
    """그 관측을 정규화해 core 최신 판으로 둔다. 다른 수집이 같은 공고를 발행한 모양이다."""
    record_id = _정규화한다(cursor, 창, payload)
    cursor.execute(
        """
        insert into core.auction_attempt (source_system, external_bid_id) values ('eat', %s)
        on conflict on constraint auction_attempt_source_external_bid_key do nothing
        """,
        (창.bid_id,),
    )
    cursor.execute(
        """
        insert into core.auction_revision (auction_attempt_id, normalized_record_id, observation_id,
                                           content_sha256, source_status, title, currency, lineage_observed)
        select auction_attempt_id, %s, %s, %s, '낙찰', '합성 공고', 'KRW', false
          from core.auction_attempt where source_system = 'eat' and external_bid_id = %s
        """,
        (record_id, 창.observation_id, _해시(), 창.bid_id),
    )


def _알리는_발행(cursor: Cursor[DictRow]) -> set[str]:
    기대 = next(
        item for item in EXPECTATIONS if item.key == "stale-validated-publication"
    )
    cursor.execute(기대.sql, dict(기대.parameters))
    return {row["publication_id"] for row in cursor.fetchall()}


def test_멈춘_발행의_공고가_더_새_관측으로_core에_있으면_알리지_않는다(
    migrated_db: MigratedDatabase,
) -> None:
    """이레 창은 다시 같은 창으로 수집되지 않아 공고가 다른 수집으로 다 들어온 뒤에도 영영 미완결이다. 운영
    ac5f7271이 그렇게 두 달 열려 있었다(2026-12-09, #388)."""
    지금 = datetime.now(UTC)
    with (
        migrated_db.connect() as connection,
        connection.cursor(row_factory=dict_row) as cursor,
    ):
        try:
            멈춘 = _멈춘_발행을_심는다(cursor, validated_at=지금 - timedelta(hours=7))
            assert str(멈춘.publication_id) in _알리는_발행(cursor)

            # 같은 공고를 뒤의 수집이 받아 core 최신 판이 이 관측 이후가 됐다.
            뒤의_수집 = _멈춘_발행을_심는다(
                cursor,
                validated_at=지금 - timedelta(minutes=5),
                bid_id=멈춘.bid_id,
                window=OTHER_WINDOW,
            )
            _core에_반영한다(cursor, 뒤의_수집, '{"source_status": "낙찰"}')

            assert str(멈춘.publication_id) not in _알리는_발행(cursor)
        finally:
            connection.rollback()


def test_core_최신_판이_옛_관측이어도_내용이_같으면_알리지_않고_다르면_알린다(
    migrated_db: MigratedDatabase,
) -> None:
    """판은 내용이 바뀔 때만 생긴다. 끝난 공고를 다시 받으면 새 판 없이 옛 판이 최신으로 남는다(운영 3건)."""
    지금 = datetime.now(UTC)
    with (
        migrated_db.connect() as connection,
        connection.cursor(row_factory=dict_row) as cursor,
    ):
        try:
            앞의_수집 = _멈춘_발행을_심는다(
                cursor, validated_at=지금 - timedelta(minutes=5), window=OTHER_WINDOW
            )
            _core에_반영한다(cursor, 앞의_수집, '{"source_status": "낙찰"}')
            멈춘 = _멈춘_발행을_심는다(
                cursor, validated_at=지금 - timedelta(hours=7), bid_id=앞의_수집.bid_id
            )
            같은_내용 = _정규화한다(cursor, 멈춘, '{"source_status": "낙찰"}')

            assert str(멈춘.publication_id) not in _알리는_발행(cursor)

            cursor.execute(
                "update ingest.normalized_record set normalized_payload = %s::jsonb"
                " where normalized_record_id = %s",
                ('{"source_status": "유찰"}', 같은_내용),
            )
            assert str(멈춘.publication_id) in _알리는_발행(cursor)
        finally:
            connection.rollback()
