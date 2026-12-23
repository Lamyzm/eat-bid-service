"""모듈 책임: 관측된 추첨 후보를 `core.reserve_price_draw`에 개정본당 한 줄로 insert-or-verify한다."""

from __future__ import annotations

from typing import Any

import psycopg

from eatbid.core.postgres_code_values import resolve_code_value
from eatbid.core.projection_models import (
    AppliedProjectionCounts,
    AuctionV2Projection,
    CodeObservation,
    ReservePriceDrawProjection,
    comparable_row,
)
from eatbid.core.repository import ProjectionContractError

_DRAW_COLUMNS = (
    "auction_revision_id, auction_attempt_id, candidate_sequences, candidate_ratios, "
    "candidate_amounts, currency, selection_code_value_ids, observation_id"
)


class ReservePriceProjectionWriter:
    """revision 하나의 추첨 후보를 옮긴다."""

    def apply(
        self,
        cursor: psycopg.Cursor[Any],
        *,
        projection: AuctionV2Projection,
        revision_id: int,
        attempt_id: int,
        allow_insert: bool,
    ) -> AppliedProjectionCounts:
        draw = projection.reserve_price_draw
        if draw is None:
            if self._find(cursor, revision_id=revision_id) is not None:
                raise ProjectionContractError(
                    "persisted reserve price draw has no observed candidates"
                )
            return AppliedProjectionCounts()
        if not allow_insert and self._find(cursor, revision_id=revision_id) is None:
            # 넣을 수 없는 재검증에서 줄이 없는 것은 충돌이 아니다. 이 표가 생기기 전에 공개한 개정본은 줄이 없고,
            # `backfill-reserve-price-draws`는 공고마다 가장 새 개정본만 옮기므로 옛 개정본은 끝까지 없다(ADR 0134
            # 결정 2). 뽑힘 표시의 코드값도 없을 수 있으므로 코드를 찾기 전에 끝낸다.
            return AppliedProjectionCounts()
        selections, code_values = self._resolve_selections(
            cursor, draw, allow_insert=allow_insert
        )
        values = (
            revision_id,
            attempt_id,
            [candidate.sequence for candidate in draw.candidates],
            [candidate.ratio for candidate in draw.candidates],
            [candidate.amount for candidate in draw.candidates],
            draw.currency,
            [selections[candidate.selection] for candidate in draw.candidates],
            projection.observation_id,
        )
        base = AppliedProjectionCounts(code_values=code_values)
        if allow_insert:
            cursor.execute(
                f"""
                insert into core.reserve_price_draw ({_DRAW_COLUMNS})
                values ({", ".join("%s" for _ in values)})
                on conflict (auction_revision_id) do nothing
                returning auction_revision_id
                """,
                values,
            )
            if cursor.fetchone() is not None:
                return base + AppliedProjectionCounts(reserve_price_draws=1)
        existing = self._find(cursor, revision_id=revision_id)
        if existing is None:
            raise ProjectionContractError("published reserve price draw is missing")
        if comparable_row(existing) != comparable_row(values):
            raise ProjectionContractError("persisted reserve price draw conflicts")
        return base

    @staticmethod
    def _resolve_selections(
        cursor: psycopg.Cursor[Any],
        draw: ReservePriceDrawProjection,
        *,
        allow_insert: bool,
    ) -> tuple[dict[CodeObservation, int], int]:
        """뽑힘 표시의 코드값 id를 찾는다. 후보 15개가 같은 표시 둘을 나눠 쓰므로 표시마다 한 번만 묻는다."""
        resolved: dict[CodeObservation, int] = {}
        inserted_total = 0
        for candidate in draw.candidates:
            if candidate.selection in resolved:
                continue
            resolved[candidate.selection], inserted = resolve_code_value(
                cursor,
                namespace=candidate.selection.namespace,
                code=candidate.selection.code,
                allow_insert=allow_insert,
            )
            inserted_total += inserted
        return resolved, inserted_total

    @staticmethod
    def _find(
        cursor: psycopg.Cursor[Any], *, revision_id: int
    ) -> tuple[Any, ...] | None:
        cursor.execute(
            f"""
            select {_DRAW_COLUMNS} from core.reserve_price_draw
            where auction_revision_id = %s for no key update
            """,
            (revision_id,),
        )
        return cursor.fetchone()
