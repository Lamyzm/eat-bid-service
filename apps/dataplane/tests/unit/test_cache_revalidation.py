from __future__ import annotations

import json
import re
from argparse import Namespace
from collections.abc import Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID

import pytest
from pydantic import SecretStr

from eatbid.cache_revalidation import (
    REVALIDATE_PATH,
    WEB_CACHED_MARTS,
    WebCacheTarget,
    all_auctions_scope,
    mart_scope,
    revalidate_web_cache,
)
from eatbid.composition import Application
from eatbid.mart.models import OpenedMartBuild

TOKEN = SecretStr("revalidate-fixture-token")
PUBLICATION_ID = UUID("45000000-0000-0000-0000-000000000001")
RELEASE_ID = UUID("45000000-0000-0000-0000-000000000002")
RUN_ID = UUID("45000000-0000-0000-0000-000000000003")
BUILD_SHA = "a" * 64
ACTIVATED_AT = datetime(2026, 9, 6, 3, 0, tzinfo=UTC)


class _기록클라이언트:
    def __init__(self, *, status_code: int = 204, error: Exception | None = None) -> None:
        self.status_code = status_code
        self.error = error
        self.calls: list[dict[str, Any]] = []

    def post(
        self,
        url: str,
        *,
        json: Mapping[str, object],
        headers: Mapping[str, str],
        timeout: float,
    ) -> Any:
        self.calls.append(
            {"url": url, "json": dict(json), "headers": dict(headers), "timeout": timeout}
        )
        if self.error is not None:
            raise self.error
        return type("응답", (), {"status_code": self.status_code})()


def _대상() -> WebCacheTarget:
    return WebCacheTarget(base_url="http://web/", token=TOKEN)


def test_발행_범위는_공고_전체_태그_하나로_보낸다() -> None:
    assert all_auctions_scope() == {"allAuctions": True}


def test_mart_범위는_활성화한_mart_이름만_싣는다() -> None:
    assert mart_scope(("org_round_summary", "win_rate_distribution_monthly")) == {
        "marts": ["org_round_summary", "win_rate_distribution_monthly"]
    }
    # 다시 만든 mart가 없으면 보낼 범위도 없다. 빈 요청은 계약이 400으로 막는다.
    assert mart_scope(()) == {}


def test_web_캐시가_없는_참가제한지역_mart는_무효화_범위에서_빠진다() -> None:
    # 이름을 실으면 web 계약이 요청 전체를 거절해 함께 만든 회차 요약의 캐시까지 남는다.
    assert mart_scope(("org_round_summary", "eligibility_round")) == {
        "marts": ["org_round_summary"]
    }
    assert mart_scope(("eligibility_round",)) == {}
    # 업체 회차 mart도 web `use cache` 태그가 없다. 이름을 실으면 web 계약이 요청 전체를 400으로 거절한다.
    assert mart_scope(("firm_round_entry",)) == {}


def test_web_캐시_mart_셋은_계약의_mart_이름_셋과_같다() -> None:
    contract = (
        Path(__file__).parents[4] / "packages" / "contracts" / "src" / "values" / "cache-tag.ts"
    ).read_text(encoding="utf-8")
    match = re.search(r"martNameSchema = z\.enum\(\[(.*?)\]\)", contract, re.DOTALL)
    assert match is not None, "martNameSchema를 찾지 못했다"
    assert set(re.findall(r'"([a-z_]+)"', match.group(1))) == WEB_CACHED_MARTS


def test_무효화는_Bearer_토큰과_함께_내부_URL로_POST한다() -> None:
    client = _기록클라이언트()

    assert revalidate_web_cache(all_auctions_scope(), target=_대상(), client=client) is True
    assert len(client.calls) == 1
    call = client.calls[0]
    assert call["url"] == f"http://web{REVALIDATE_PATH}"
    assert call["json"] == {"allAuctions": True}
    assert call["headers"]["authorization"] == f"Bearer {TOKEN.get_secret_value()}"


def test_설정이_없거나_범위가_비면_부르지_않는다() -> None:
    client = _기록클라이언트()

    assert revalidate_web_cache(all_auctions_scope(), target=None, client=client) is False
    assert revalidate_web_cache({}, target=_대상(), client=client) is False
    assert client.calls == []


def test_실패는_발행을_멈추지_않고_JSON_한_줄_로그만_남긴다(
    capsys: pytest.CaptureFixture[str],
) -> None:
    client = _기록클라이언트(error=RuntimeError("connect timeout to 10.0.0.1"))

    assert revalidate_web_cache(all_auctions_scope(), target=_대상(), client=client) is False

    line = capsys.readouterr().err.strip()
    record = json.loads(line)
    assert record["event"] == "cache-revalidate-failed"
    assert record["reason"] == "RuntimeError"
    assert record["url"] == f"http://web{REVALIDATE_PATH}"


def test_204가_아닌_응답도_실패로_남기지만_예외를_올리지_않는다(
    capsys: pytest.CaptureFixture[str],
) -> None:
    client = _기록클라이언트(status_code=401)

    assert revalidate_web_cache(mart_scope(("org_round_summary",)), target=_대상(), client=client) is False

    record = json.loads(capsys.readouterr().err.strip())
    assert record["event"] == "cache-revalidate-failed"
    assert record["status"] == 401


def test_로그와_요청에_토큰_값이_노출되지_않는다(
    capsys: pytest.CaptureFixture[str],
) -> None:
    client = _기록클라이언트(error=RuntimeError(TOKEN.get_secret_value()))

    revalidate_web_cache(all_auctions_scope(), target=_대상(), client=client)

    assert TOKEN.get_secret_value() not in capsys.readouterr().err


class _발행저장소:
    def require_publication_corpus(self, *_args: object) -> None:
        return None


class _투영저장소:
    def project_publication(self, **_kwargs: object) -> None:
        return None


class _mart저장소:
    def __init__(self, reusable: OpenedMartBuild | None = None) -> None:
        self._reusable = reusable
        self.열린_횟수 = 0

    def run_mode(self, _run_id: UUID) -> str | None:
        return "poll-open"

    def reusable_build(self, _plan: Any) -> OpenedMartBuild | None:
        return self._reusable

    def open_build(self, _plan: Any) -> OpenedMartBuild:
        self.열린_횟수 += 1
        # 같은 봉인된 입력의 결과가 이미 공개 중인 상태다. 다시 쌓지 않고 활성 결과만 돌려준다.
        return OpenedMartBuild(build_id=7, status="active", row_count=3)


def _애플리케이션(
    기록: list[Mapping[str, object]] | None = None, *, 저장소: _mart저장소 | None = None
) -> Application:
    return Application(
        connection=None,
        http_client=None,
        release_repository=_발행저장소(),
        projection_repository=_투영저장소(),
        mart_repository=저장소 or _mart저장소(),
        notify_cache=None if 기록 is None else 기록.append,
    )


def _발행인자() -> Namespace:
    return Namespace(
        source_release_id=RELEASE_ID,
        run_id=RUN_ID,
        publication_id=PUBLICATION_ID,
        build_sha=BUILD_SHA,
        activated_at=ACTIVATED_AT,
    )


def test_발행이_끝난_뒤에만_공고_전체_무효화를_알린다() -> None:
    기록: list[Mapping[str, object]] = []

    _애플리케이션(기록).project(_발행인자())

    assert 기록 == [{"allAuctions": True}]


def _mart인자(mart: list[str] | None = None) -> Namespace:
    return Namespace(
        mart=mart,
        source_release_id=RELEASE_ID,
        run_id=RUN_ID,
        publication_id=PUBLICATION_ID,
        calc_version="mart-r2",
        build_sha=BUILD_SHA,
        parser_version="eat-v2",
        region_scheme=None,
        as_of=ACTIVATED_AT,
        built_at=ACTIVATED_AT,
    )


def test_활성_전환이_끝난_뒤_다시_만든_mart_이름만_알린다() -> None:
    기록: list[Mapping[str, object]] = []

    results = _애플리케이션(기록).build_marts(_mart인자())

    # poll-open run의 발행 뒤에는 스냅샷만 다시 만들고 그것만 무효화 범위에 들어간다(ADR 0060).
    rebuilt = ["open_auction_snapshot"]
    assert [result.mart_name for result in results] == rebuilt
    assert 기록 == [{"marts": rebuilt}]


def test_같은_내용이라_활성_build를_그대로_쓴_회차는_새로_짓지_않고_캐시도_비우지_않는다() -> (
    None
):
    기록: list[Mapping[str, object]] = []
    저장소 = _mart저장소(
        reusable=OpenedMartBuild(build_id=5, status="active", row_count=12)
    )

    (result,) = _애플리케이션(기록, 저장소=저장소).build_marts(_mart인자())

    assert (result.build_id, result.row_count, result.status) == (5, 12, "active")
    assert 저장소.열린_횟수 == 0
    assert mart_scope(()) == {} and 기록 == [{}]


def test_사람이_mart_이름을_대고_부르면_같은_내용이어도_새로_짓는다() -> None:
    저장소 = _mart저장소(
        reusable=OpenedMartBuild(build_id=5, status="active", row_count=12)
    )

    (result,) = _애플리케이션(저장소=저장소).build_marts(
        _mart인자(["open_auction_snapshot"])
    )

    assert result.build_id == 7
    assert 저장소.열린_횟수 == 1


def test_무효화_설정이_없는_조립에서도_발행은_그대로_끝난다() -> None:
    _애플리케이션().project(_발행인자())
