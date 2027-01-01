"""모듈 책임: 보기 전용 접속을 쓸 수 없을 때 까닭과 갱신 방법을 알리고, 받은 토큰과 비밀번호를 파일 밖으로 내지 않음을 고정한다."""

from __future__ import annotations

import base64
import contextlib
import json
import subprocess
from datetime import UTC, datetime, timedelta
from pathlib import Path

import psycopg
import pytest

from eatbid.cli import ops_access, ops_sql
from eatbid.cli.ops_sql import format_table

_지금 = datetime(2027, 1, 1, 0, 0, tzinfo=UTC)


def _토큰(만료: datetime) -> str:
    본문 = base64.urlsafe_b64encode(json.dumps({"exp": int(만료.timestamp())}).encode()).decode().rstrip("=")
    return f"머리.{본문}.서명"


class _가짜_kubectl:
    """부른 인자를 적고, 인자에 든 낱말로 답을 고른다."""

    def __init__(self, 답: dict[str, tuple[int, str, str]]) -> None:
        self.답 = 답
        self.부름: list[tuple[str | None, tuple[str, ...]]] = []

    def __call__(
        self, *args: str, context: str | None = ops_access.READ_CONTEXT
    ) -> subprocess.CompletedProcess[bytes]:
        self.부름.append((context, args))
        for 낱말, (code, stdout, stderr) in self.답.items():
            if 낱말 in args:
                return subprocess.CompletedProcess(args, code, stdout.encode(), stderr.encode())
        return subprocess.CompletedProcess(args, 0, b"", b"")


@pytest.fixture
def 폴더(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    return tmp_path / ".kube"


def _막힌_까닭(monkeypatch: pytest.MonkeyPatch, 답: dict[str, tuple[int, str, str]]) -> str:
    monkeypatch.setattr(ops_access, "kubectl", _가짜_kubectl(답))
    with pytest.raises(ops_access.ReadAccessError) as 오류:
        ops_access.require_read_access(_지금)
    return str(오류.value)


def test_문맥이_없으면_만드는_명령을_알린다(폴더: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    까닭 = _막힌_까닭(monkeypatch, {"get-contexts": (1, "", "error: context not found")})

    assert "eatbid-prod-read" in 까닭
    assert "pnpm ops:access" in 까닭


def test_만료된_토큰은_만료_시각과_갱신_명령을_알린다(폴더: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    폴더.mkdir()
    ops_access.token_file().write_text(_토큰(_지금 - timedelta(minutes=1)), encoding="utf-8")

    까닭 = _막힌_까닭(monkeypatch, {})

    assert "2027-01-01 08:59 KST에 만료" in 까닭
    assert "pnpm ops:access" in 까닭


def test_만료_전이라도_서버가_거절하면_갱신_명령을_알린다(폴더: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    폴더.mkdir()
    ops_access.token_file().write_text(_토큰(_지금 + timedelta(days=1)), encoding="utf-8")

    까닭 = _막힌_까닭(
        monkeypatch, {"whoami": (1, "", "error: You must be logged in to the server (Unauthorized)")}
    )

    assert "받지 않습니다" in 까닭
    assert "pnpm ops:access" in 까닭


@pytest.mark.parametrize(
    ("실패", "까닭"),
    [
        (FileNotFoundError("kubectl"), "찾지 못했습니다"),
        (subprocess.TimeoutExpired("kubectl", 60), "답하지 않았습니다"),
    ],
)
def test_kubectl을_부르지_못해도_까닭으로_끝난다(
    실패: Exception, 까닭: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def 실패한다(*_: object, **__: object) -> None:
        raise 실패

    monkeypatch.setattr(subprocess, "run", 실패한다)

    assert ops_sql.main(["select 1"]) == 1
    assert 까닭 in capsys.readouterr().err


def test_DB가_연결을_받지_않으면_DB가_말한_까닭을_알린다(
    폴더: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    폴더.mkdir()
    ops_access.password_file().write_text("", encoding="utf-8")
    monkeypatch.setattr(ops_access, "_port_forward", lambda: contextlib.nullcontext(5432))

    def 거절한다(**_: object) -> None:
        raise psycopg.OperationalError('role "eatbid_ops_read" is not permitted to log in')

    monkeypatch.setattr(psycopg, "connect", 거절한다)

    with (
        pytest.raises(ops_access.ReadAccessError, match="not permitted to log in"),
        ops_access.read_only_connection(),
    ):
        pass


def test_ops_sql은_접속을_못_쓰면_까닭을_내고_실패로_끝난다(
    폴더: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(ops_access, "kubectl", _가짜_kubectl({"get-contexts": (1, "", "")}))

    assert ops_sql.main(["select 1"]) == 1
    assert "pnpm ops:access" in capsys.readouterr().err


def test_토큰과_비밀번호는_파일에만_쓰고_명령_인자에_싣지_않는다(
    폴더: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    토큰 = _토큰(_지금 + timedelta(days=30))
    비밀번호 = "a:b\\c"
    가짜 = _가짜_kubectl(
        {
            "view": (0, "운영-클러스터", ""),
            "token": (0, 토큰, ""),
            "secret": (0, base64.b64encode(비밀번호.encode()).decode(), ""),
        }
    )
    monkeypatch.setattr(ops_access, "kubectl", 가짜)

    assert ops_access.renew_token() == _지금 + timedelta(days=30)
    ops_access.renew_database_password()

    assert ops_access.token_file().read_text(encoding="utf-8") == 토큰
    assert ops_access.password_file().read_text(encoding="utf-8") == (
        "127.0.0.1:*:eatbid:eatbid_ops_read:a\\:b\\\\c\n"
    )
    인자 = json.dumps([args for _, args in 가짜.부름], ensure_ascii=False)
    assert 토큰 not in 인자
    assert 비밀번호 not in 인자
    출력 = capsys.readouterr()
    assert 출력.out == ""
    assert 출력.err == ""
    # 관리자 문맥은 토큰과 비밀번호를 받을 때만 쓰고, 지금 고른 문맥은 바꾸지 않는다.
    assert [args[2] for context, args in 가짜.부름 if context == "eatbid-prod"] == ["create", "get"]
    assert not any("use-context" in args for _, args in 가짜.부름)


def test_표는_빈_값과_행_수를_보인다() -> None:
    assert format_table(["이름", "n"], [("가", 1), (None, 20)]) == "이름  n\n--  --\n가   1\n    20\n(2행)"
