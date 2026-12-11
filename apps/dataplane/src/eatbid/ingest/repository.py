"""모듈 책임: raw-first capture 실행과 observation 저장 port 계약을 정의한다."""

from __future__ import annotations

import json
from collections.abc import Mapping
from datetime import datetime
from hashlib import sha256
from typing import Literal, Protocol
from uuid import UUID

from eatbid.ingest.models import (
    CapturedObservation,
    CaptureRequest,
    PlannedRequestUnit,
)
from eatbid.source.client import SourceResponse
from eatbid.storage.object_store import StoredRawObject

# eaT 목록 조회의 날짜 창으로 번역되는 모드다. `discover --mode`가 받는 값이 정확히 이 셋이다.
# `poll-results`는 평일 오전 개찰 결과만 빨리 받는 정시 실행이다(ADR 0064). 목록은 poll-open과 같은 창으로 다 읽고 상세는
# 상태가 바뀐 공고만 부른다.
CollectionRunMode = Literal["poll-open", "daily-reconcile", "backfill", "poll-results"]
# `reference`는 창이 없는 실행이다. 정부 공개 파일 한 벌이 곧 관측 하나여서 번역할 기간이 없다.
# run 정체성·실패 분류·관측 보존 규칙은 수집과 같으므로 run mode 목록에는 함께 두되, 창을 만드는
# 목록과는 분리한다. 하나로 두면 `discover --mode reference`가 받아들여지고 창이 비어 버린다.
ReferenceRunMode = Literal["reference"]
# eaT가 자기 코드에 붙여 부르는 이름과 유효기간을 받아 오는 실행이다. `reference`와 합치지 않는 이유는
# 소스 경계가 다르기 때문이다 — 실패 모양도, 어느 semaphore를 잡는지도, 무엇을 봉인하는지도 다르다.
# 한 이름으로 묶으면 run 표가 "정부 파일을 받았다"와 "eaT 어휘를 받았다"를 구분하지 못한다.
CodeVocabularyRunMode = Literal["code-vocabulary"]
# 감시 줄(ADR 0115 결정 3)이다. 목록·상세를 eaT에서 받는 수집 run이지만 `discover --mode`가 받지 않는다 — 상세 선택이 기준
# release가 아니라 `new` 판정이라 일반 discover로 부르면 전부 다시 부른다. `watch-tick`(#636)만 이 모드로 run을 연다.
WatchRunMode = Literal["watch"]
# 네 목록의 합을 Literal로 다시 적는 이유: `Literal[...] | Literal[...]`은 `get_args`가 문자열이
# 아니라 Literal 타입들을 돌려주어 값 검사가 조용히 통과한다. 다섯이 어긋나지 않는지는
# `tests/unit/test_run_modes.py`가 고정한다.
# 목록을 읽고 상세를 고르는 발견이 받는 모드다. 창을 만드는 네 모드에 감시 줄을 더한다 — 감시 줄도 목록을 다 읽지만 상세 선택만
# `new` 판정으로 바뀐다(ADR 0115 결정 3). `discover --mode`는 여전히 `CollectionRunMode`만 받는다.
DiscoveryRunMode = Literal["poll-open", "daily-reconcile", "backfill", "poll-results", "watch"]
CaptureRunMode = Literal[
    "poll-open", "daily-reconcile", "backfill", "poll-results", "reference", "code-vocabulary", "watch"
]


def canonical_request_params(params: Mapping[str, str]) -> bytes:
    if not isinstance(params, Mapping) or any(
        not isinstance(key, str) or not isinstance(value, str)
        for key, value in params.items()
    ):
        raise TypeError("request params must map strings to strings")
    try:
        rendered = json.dumps(
            dict(params),
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        )
        return rendered.encode("utf-8")
    except UnicodeEncodeError as error:
        raise ValueError("request params must contain valid Unicode") from error


def request_params_sha256(params: Mapping[str, str]) -> str:
    return sha256(canonical_request_params(params)).hexdigest()


class IngestRepository(Protocol):
    def start_run(
        self,
        *,
        run_id: UUID,
        mode: CaptureRunMode,
        build_sha: str,
        parser_version: str,
        started_at: datetime,
        expected_count: int,
        workflow_name: str | None = None,
    ) -> None: ...

    def plan_request_unit(
        self,
        *,
        run_id: UUID,
        source: str,
        endpoint: str,
        params: Mapping[str, str],
        expected_count: int,
    ) -> PlannedRequestUnit: ...

    def finalize_run_expected_count(
        self, *, run_id: UUID, expected_count: int
    ) -> None: ...

    def complete_discovery_run(self, *, run_id: UUID, completed_at: datetime) -> None: ...

    def record_observation(
        self,
        *,
        request: CaptureRequest,
        response: SourceResponse,
        stored: StoredRawObject,
        failure_category: str | None,
    ) -> CapturedObservation: ...

    def reserve_capture(
        self, *, request: CaptureRequest, response: SourceResponse,
        content_sha256: str,
    ) -> CapturedObservation | None: ...

    def find_captured_observation(
        self, *, request: CaptureRequest
    ) -> CapturedObservation | None: ...

    def release_capture(self, *, request: CaptureRequest) -> None: ...

    def fail_run(
        self, *, run_id: UUID, failure_category: str, failed_at: datetime
    ) -> None: ...
