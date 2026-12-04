"""모듈 책임: 서버 맞춤 계산 재현이 서버 fixture 정답과 같은 배수·기대값을 고르고 서버 표를 빠짐없이 읽는지 고정한다."""
import re

import pytest

from market_pick import DOMAIN_DIR, load_distribution, load_method, pick

FIXTURE = DOMAIN_DIR / "__fixtures__" / "market-position-pick.ts"


def _server_fixture():
    source = FIXTURE.read_text(encoding="utf-8")
    body = source.split("rounds: [", 1)[1].split("expected:", 1)[0]
    rounds = [[float(value) for value in re.findall(r'"([\d.]+)"', row)] for row in re.findall(r"\[([^\[\]]+)\]", body)]
    def expected(name):
        block = re.search(rf"{name}:\s*\{{\s*multiples:\s*\[([^\]]*)\],\s*expectedWins:\s*([\d.]+)", source)
        return tuple(re.findall(r'"([\d.]+)"', block.group(1))), float(block.group(2))
    return rounds, expected("oneTicket"), expected("twoTickets")


def test_서버_fixture와_같은_한_장_배수와_기대값을_고른다():
    rounds, (multiples, wins), _ = _server_fixture()
    result = pick(rounds, 1, load_method(), load_distribution())
    assert result.multiples == multiples
    assert result.in_sample_expected_wins == pytest.approx(wins, abs=5e-7)


def test_서버_fixture와_같은_두_장_배수와_기대값을_고른다():
    rounds, _, (multiples, wins) = _server_fixture()
    result = pick(rounds, 2, load_method(), load_distribution())
    assert result.multiples == multiples
    assert result.in_sample_expected_wins == pytest.approx(wins, abs=5e-7)


def test_분포표를_서버_파일에서_매듭_빠짐없이_읽는다():
    distribution = load_distribution()
    assert distribution.parts[-1] == 1_000_000
    assert all(left <= right for left, right in zip(distribution.parts, distribution.parts[1:]))
    assert distribution.cumulative_at(0.5) == 0
    assert distribution.cumulative_at(1.5) == 1


def test_방법_상수를_서버_표에서_읽어_격자를_만든다():
    method = load_method()
    assert method.window_months > 0 and method.minimum_rounds > 0
    assert method.grid == tuple(sorted(method.grid)) and len(set(method.grid)) == len(method.grid)
