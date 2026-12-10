"""소스 정중함 숫자(시간 제한·재시도 예산·보류 간격)가 `eatbid.source.policy` 밖에 다시 생기면 잡는다(#579).

같은 숫자가 설정 기본값과 client·재시도 값 객체 기본값에 두 벌로 있었고, 주석만이 "어긋나면 서로 다른 예산으로
돈다"고 경고했다. 주석 대신 이 검사가 막는다. 판정은 문법만 본다.

- `eatbid/source/**`(policy.py 제외)와 `pipeline/source_hold.py`: 0이 아닌 숫자로 `timedelta(...)`(별칭 포함)를
  만들거나 `httpx.Timeout(...)`에 숫자를 넘기거나, 이름의 낱말에 timeout·backoff·max_attempts·retry·hold가 든
  변수·필드·함수 인자 기본값에 숫자(숫자만으로 접히는 식, 숫자만 든 튜플 포함)를 두면 실패한다.
- `config.py`: `SOURCE_*_TIMEOUT_SECONDS`·`SOURCE_RETRY_*` 환경변수 필드의 기본값(위치 인자·`default=`)이 숫자면 실패한다.

이 검사는 흔한 꼴을 막는 문법 검사다. 정책 이름이 아닌 상수나 `time.sleep(5)` 같은 직접 호출까지 다 잡지는 못한다.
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
# 이름을 `_` 낱말로 끊어 본다. `threshold` 같은 무관한 이름이 `hold`에 걸리지 않게 한다.
POLICY_NAME = re.compile(
    r"(?:^|_)(?:timeouts?|backoffs?|retry|retries|holds?|max_attempts?)(?:_|$)",
    re.IGNORECASE,
)
POLICY_ENV = re.compile(r"^SOURCE_(.+_TIMEOUT_SECONDS|RETRY_.+)$")


def _is_number(node: ast.expr | None) -> bool:
    """숫자 리터럴이거나 숫자 리터럴만으로 접히는 식(`-5`, `5 * 2`)이면 참이다."""
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub | ast.UAdd):
        return _is_number(node.operand)
    if isinstance(node, ast.BinOp):
        return _is_number(node.left) and _is_number(node.right)
    return (
        isinstance(node, ast.Constant)
        and isinstance(node.value, int | float)
        and not isinstance(node.value, bool)
    )


def _is_numeric_literal(node: ast.expr | None) -> bool:
    if isinstance(node, ast.Tuple | ast.List):
        return bool(node.elts) and all(_is_number(element) for element in node.elts)
    return _is_number(node)


_FOLD = {
    ast.Add: lambda a, b: a + b,
    ast.Sub: lambda a, b: a - b,
    ast.Mult: lambda a, b: a * b,
    ast.Div: lambda a, b: a / b,
    ast.FloorDiv: lambda a, b: a // b,
    ast.Pow: lambda a, b: a**b,
}


def _fold(node: ast.expr) -> float:
    """`_is_number`가 참인 식만 받는다. 계산 결과로 `timedelta(0)` 같은 0을 가려낸다."""
    if isinstance(node, ast.UnaryOp):
        value = _fold(node.operand)
        return -value if isinstance(node.op, ast.USub) else value
    if isinstance(node, ast.BinOp):
        operator = _FOLD.get(type(node.op))
        # 모르는 연산자는 0이 아닌 것으로 본다. 놓치느니 한 번 더 묻는 편이 낫다.
        return 1 if operator is None else operator(_fold(node.left), _fold(node.right))
    assert isinstance(node, ast.Constant) and isinstance(node.value, int | float)
    return node.value


def _is_nonzero_number(node: ast.expr) -> bool:
    return _is_number(node) and _fold(node) != 0


def _call_name(node: ast.Call) -> str:
    return ast.unparse(node.func)


def _timedelta_names(tree: ast.Module) -> set[str]:
    """`from datetime import timedelta as td` 같은 별칭도 timedelta 생성으로 본다."""
    names = {"timedelta"}
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module == "datetime":
            names |= {
                alias.asname or alias.name
                for alias in node.names
                if alias.name == "timedelta"
            }
    return names


def _target_names(node: ast.Assign | ast.AnnAssign) -> list[str]:
    targets = node.targets if isinstance(node, ast.Assign) else [node.target]
    return [ast.unparse(target) for target in targets]


def _argument_defaults(
    node: ast.FunctionDef | ast.AsyncFunctionDef,
) -> list[tuple[str, ast.expr | None]]:
    positional = [*node.args.posonlyargs, *node.args.args]
    paired = list(
        zip(positional[len(positional) - len(node.args.defaults) :], node.args.defaults)
    )
    paired += list(zip(node.args.kwonlyargs, node.args.kw_defaults))
    return [(argument.arg, default) for argument, default in paired]


def _violations(path: Path) -> list[str]:
    return _violations_in(
        path.read_text(encoding="utf-8"), path.relative_to(SOURCE_ROOT).as_posix()
    )


def _violations_in(source: str, label: str) -> list[str]:
    tree = ast.parse(source, filename=label)
    timedelta_names = _timedelta_names(tree)
    found: list[str] = []
    for node in ast.walk(tree):
        where = f"{label}:{getattr(node, 'lineno', 0)}"
        if isinstance(node, ast.Call):
            name = _call_name(node)
            arguments = [*node.args, *(keyword.value for keyword in node.keywords)]
            is_timedelta = name in timedelta_names or name.endswith(".timedelta")
            if is_timedelta and any(map(_is_nonzero_number, arguments)):
                found.append(f"{where} {ast.unparse(node)}")
            if name.endswith("Timeout") and any(map(_is_number, arguments)):
                found.append(f"{where} {ast.unparse(node)}")
        elif isinstance(node, ast.Assign | ast.AnnAssign) and node.value is not None:
            names = [name for name in _target_names(node) if POLICY_NAME.search(name)]
            if names and _is_numeric_literal(node.value):
                found.append(f"{where} {', '.join(names)} = {ast.unparse(node.value)}")
        elif isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef):
            for argument, default in _argument_defaults(node):
                if (
                    default is not None
                    and POLICY_NAME.search(argument)
                    and _is_numeric_literal(default)
                ):
                    found.append(
                        f"{where} {node.name}({argument}={ast.unparse(default)})"
                    )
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
        default = next(
            (keyword.value for keyword in node.keywords if keyword.arg == "default"),
            node.args[0] if node.args else None,
        )
        if default is not None and _is_numeric_literal(default):
            literal_defaults.append(f"{alias} = {ast.unparse(default)}")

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


@pytest.mark.parametrize(
    "code",
    [
        "CONNECT_TIMEOUT_SECONDS = 10.0",
        "HOLD_STEPS_MINUTES = (15, 30, 60)",
        "class Policy:\n    max_attempts: int = 5",
        "from datetime import timedelta as td\nWINDOW = td(hours=24)",
        "from datetime import timedelta\nX = timedelta(seconds=5 * 2)",
        "def build(timeout: float = 30.0) -> None: ...",
        "def build(*, retry_backoff=-5) -> None: ...",
        "import httpx\nT = httpx.Timeout(10)",
    ],
)
def test_검사는_정책_숫자를_다시_적는_흔한_꼴을_잡는다(code: str) -> None:
    assert _violations_in(code, "source/_probe.py") != []


@pytest.mark.parametrize(
    "code",
    [
        "attempts: int = 1",
        "threshold = 3",
        "from datetime import timedelta\nZERO = timedelta(0)",
        "WARMUP_MAX_RESPONSE_BYTES = 2 * 1024 * 1024",
    ],
)
def test_검사는_정책과_무관한_숫자는_잡지_않는다(code: str) -> None:
    assert _violations_in(code, "source/_probe.py") == []
