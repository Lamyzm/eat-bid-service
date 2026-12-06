"""모듈 책임: 학습 맞춤 특징의 자연로그를 CPU·C 라이브러리와 무관하게 정확히 반올림한 float64로 계산한다.

`np.log`는 C 라이브러리(Windows UCRT·glibc·musl)나 CPU의 SIMD 경로(AVX-512)마다 결과의 마지막 자리가 다르다. 셋 다 참값에서
1 ULP 안이지만 어긋나는 입력이 서로 다르다(2026-12-06 실측: 0.05~50 사이 입력 60,000개 중 UCRT 47개·musl 30개가 정확한 반올림과
1 ULP 다름). 그러면 같은 공고의 특징이 운영 노드의 CPU나 이미지에 따라 달라지고, 짝 특징을 float32로 바꿀 때 드물게 한 자리가
뒤집혀 1·2등 칸 차이가 1e-8대인 공고의 칸이 갈릴 수 있다. 그래서 log만은 십진 50자리로 계산해 가장 가까운 float64로 반올림한다.
알려진 반올림 최악 입력도 120비트 안팎이면 갈리므로 50자리(약 166비트)면 이중 반올림이 생기지 않는다.

연구 정답은 Windows `np.log`(UCRT)로 만들었으므로 log에서 나온 특징은 연구와 1 ULP까지 다를 수 있다. 그 대조 기준은
`tests/learned_pick/test_research_parity.py`가 소유한다.
"""

from __future__ import annotations

from decimal import ROUND_HALF_EVEN, Context, Decimal

import numpy as np
import numpy.typing as npt

# 반올림 최악 입력도 120비트 안팎이면 갈린다. 넉넉히 50자리로 두고, 단위 시험이 100자리 참값과 대조한다.
_CONTEXT = Context(prec=50, rounding=ROUND_HALF_EVEN)


def correctly_rounded_log(values: npt.ArrayLike) -> npt.NDArray[np.float64]:
    """`np.log`와 같은 모양·특수값(0 → −inf, 음수·NaN → NaN, inf → inf)을 내되 양의 유한수는 정확히 반올림한 값을 낸다.

    특수값은 IEEE가 결과를 정하므로 플랫폼마다 같다. 같은 입력이 많으므로(참여 수·상한 처리된 비) 고유값만 계산한다.
    """
    array = np.asarray(values, dtype=np.float64)
    with np.errstate(divide="ignore", invalid="ignore"):
        out = np.log(array)
    finite = np.isfinite(array) & (array > 0)
    if finite.any():
        unique, inverse = np.unique(array[finite], return_inverse=True)
        logs = np.array(
            [float(_CONTEXT.ln(Decimal(x))) for x in unique.tolist()],
            dtype=np.float64,
        )
        out[finite] = logs[inverse]
    return out
