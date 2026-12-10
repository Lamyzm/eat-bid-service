"""소스 정중함 숫자(시간 제한·재시도 예산·보류 간격)가 `eatbid.source.policy` 밖에 다시 생기면 잡는다(#579).

같은 숫자가 설정 기본값과 client·재시도 값 객체 기본값에 두 벌로 있었고, 주석만이 "어긋나면 서로 다른 예산으로
돈다"고 경고했다. 주석 대신 이 검사가 막는다. 판정은 문법만 본다.

- `eatbid/source/**`(policy.py 제외)와 `pipeline/source_hold.py`: 0이 아닌 숫자 리터럴로 `timedelta(...)`를
  만들거나 `httpx.Timeout(...)`에 숫자 리터럴을 넘기거나, 이름에 timeout·backoff·max_attempt·retry·hold가 든
  변수·필드에 숫자 리터럴(이나 숫자 리터럴만 든 튜플)을 대입하면 실패한다.
- `config.py`: `SOURCE_*_TIMEOUT_SECONDS`·`SOURCE_RETRY_*` 환경변수 필드의 기본값이 숫자 리터럴이면 실패한다.
"""

from __future__ import annotations

import ast
import re
from datetime import timedelta
from pathlib import Path

import pytest

from eatbid.config import ApplicationSettings
from eatbid.source import policy
from eatbid.source.retry import DEFAULT_TRANSIENT_RETRY_POLICY

SOURCE_ROOT = Path(__file__).resolve().parents[2] / "src" / "eatbid"
POLICY_FILE = SOURCE_ROOT / "source" / "policy.py"
GOVERNED_FILES = sorted(
    [path for path in (SOURCE_ROOT / "source").rglob("*.py") if path != POLICY_FILE]
    + [SOURCE_ROOT / "pipeline" / "source_hold.py"]
)
POLICY_NAME = re.compile(r"timeout|backoff|max_attempt|retry|hold", re.IGNORECASE)
POLICY_ENV = re.compile(r"^SOURCE_(.+_TIMEOUT_SECONDS|RETRY_.+)$")


def _is_number(node: ast.expr) -> bool:
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
        node = node.operand
    return (
        isinstance(node, ast.Constant)
        and isinstance(node.value, int | float)
        and not isinstance(node.value, bool)
    )


def _is_nonzero_number(node: ast.expr) -> bool:
    return _is_number(node) and ast.literal_eval(node) != 0


def _call_name(node: ast.Call) -> str:
    return ast.unparse(node.func)


def _target_names(node: ast.Assign | ast.AnnAssign) -> list[str]:
    targets = node.targets if isinstance(node, ast.Assign) else [node.target]
    return [ast.unparse(target) for target in targets]


def _violations(path: Path) -> list[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    found: list[str] = []
    for node in ast.walk(tree):
        where = (
            f"{path.relative_to(SOURCE_ROOT).as_posix()}:{getattr(node, 'lineno', 0)}"
        )
        if isinstance(node, ast.Call):
            name = _call_name(node)
            arguments = [*node.args, *(keyword.value for keyword in node.keywords)]
            if name.endswith("timedelta") and any(map(_is_nonzero_number, arguments)):
                found.append(f"{where} {ast.unparse(node)}")
            if name.endswith("Timeout") and any(map(_is_number, arguments)):
                found.append(f"{where} {ast.unparse(node)}")
        elif isinstance(node, ast.Assign | ast.AnnAssign) and node.value is not None:
            names = [name for name in _target_names(node) if POLICY_NAME.search(name)]
            literal = _is_number(node.value) or (
                isinstance(node.value, ast.Tuple | ast.List)
                and bool(node.value.elts)
                and all(_is_number(element) for element in node.value.elts)
            )
            if names and literal:
                found.append(f"{where} {', '.join(names)} = {ast.unparse(node.value)}")
    return found


def test_소스_정책_숫자는_policy_밖의_source_모듈과_보류_규칙에_리터럴로_다시_적히지_않는다() -> (
    None
):
    assert GOVERNED_FILES, "검사 대상 파일을 찾지 못했다"
    violations = [item for path in GOVERNED_FILES for item in _violations(path)]

    assert violations == [], (
        "소스 시간 제한·재시도·보류 숫자는 eatbid/source/policy.py에만 둔다:\n"
        + "\n".join(violations)
    )


def test_설정의_소스_시간_제한과_재시도_기본값은_리터럴이_아니라_policy에서_온다() -> (
    None
):
    config = SOURCE_ROOT / "config.py"
    tree = ast.parse(config.read_text(encoding="utf-8"), filename=str(config))
    literal_defaults: list[str] = []
    governed: list[str] = []
    for node in ast.walk(tree):
        if not (isinstance(node, ast.Call) and _call_name(node) == "Field"):
            continue
        alias = next(
            (
                keyword.value.value
                for keyword in node.keywords
                if keyword.arg == "validation_alias"
                and isinstance(keyword.value, ast.Constant)
                and isinstance(keyword.value.value, str)
            ),
            None,
        )
        if alias is None or not POLICY_ENV.match(alias):
            continue
        governed.append(alias)
        if node.args and _is_number(node.args[0]):
            literal_defaults.append(f"{alias} = {ast.unparse(node.args[0])}")

    assert len(governed) == 8, governed
    assert literal_defaults == []


def test_설정_기본값과_재시도_값_객체_기본값이_policy의_같은_숫자를_쓴다() -> None:
    settings = ApplicationSettings(
        DATABASE_URL="postgresql://user:password@localhost:5432/eatbid",
        R2_ENDPOINT_URL="https://account.r2.cloudflarestorage.com",
        R2_BUCKET="eatbid-raw",
        R2_ACCESS_KEY_ID="key",
        R2_SECRET_ACCESS_KEY="secret",
    )

    assert settings.source_connect_timeout_seconds == 10
    assert settings.source_read_timeout_seconds == 30
    assert settings.source_write_timeout_seconds == 10
    assert settings.source_pool_timeout_seconds == 10
    assert (
        settings.source_retry_max_attempts
        == DEFAULT_TRANSIENT_RETRY_POLICY.max_attempts
        == 5
    )
    assert timedelta(seconds=settings.source_retry_initial_backoff_seconds) == (
        DEFAULT_TRANSIENT_RETRY_POLICY.initial_backoff
    )
    assert settings.source_retry_backoff_multiplier == (
        DEFAULT_TRANSIENT_RETRY_POLICY.backoff_multiplier
    )
    assert timedelta(seconds=settings.source_retry_max_total_backoff_seconds) == (
        DEFAULT_TRANSIENT_RETRY_POLICY.max_total_backoff
    )


def test_보류_계단은_15분에서_두_배씩_늘어_하루에서_멈추고_최근_창은_하루다() -> None:
    assert policy.HOLD_STEPS[0] == timedelta(minutes=15)
    assert all(
        later == earlier * 2
        for earlier, later in zip(
            policy.HOLD_STEPS, policy.HOLD_STEPS[1:-1], strict=False
        )
    )
    assert policy.HOLD_STEPS[-1] == timedelta(hours=24)
    assert policy.RECENT_HOLD_WINDOW == timedelta(hours=24)


def test_초_정수_경계는_초로_떨어지지_않는_정책_값을_거부한다() -> None:
    assert policy.whole_seconds(timedelta(minutes=2)) == 120
    with pytest.raises(ValueError):
        policy.whole_seconds(timedelta(milliseconds=1500))
