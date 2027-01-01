"""모듈 책임: eaT 참가제한지역 코드가 어느 자리 지역에 드는지와 공고가 어느 자리 지역에 열리는지를 묻는 SQL 식을 한 곳에 적는다.

규칙의 권위는 `packages/domain/src/geo/seat-area.ts`이고(ADR 0152 결정 4) 서버는 그것으로 값을 준다. 여기 SQL은 같은 규칙을 옮긴 것이다. 둘이 같은
답을 내는지는 `seat-area-cases.json`을 두 쪽 시험이 함께 읽어 확인한다. 규칙을 고치면 두 곳과 그 파일을 함께 고친다.

값을 계산할 공고를 고르는 학습 맞춤과 업체마다 넣은 자리를 세는 mart가 함께 쓴다. 감시 회차도 읽으므로 numpy를 쓰는 모듈을 들이지 않는다.
"""

from __future__ import annotations

NOTICE_AREA_ROLE = "eligibility_area"

# 시도 하나가 자리 하나인 시도의 `전체` 코드다.
_SINGLE_SEAT_SIDOS = (
    "01000",
    "02000",
    "03000",
    "04000",
    "05000",
    "06000",
    "07000",
    "16000",
    "17000",
)
# 코드의 앞 두 자리가 말하는 시도와 다른 시도의 자리에 드는 구와 군이다.
_SEAT_IN_OTHER_SIDO = {
    "18060": "05000",
    "18061": "05000",
    "18062": "05000",
    "18063": "05000",
    "18064": "05000",
    "14604": "03000",
    "11718": "17000",
}
# 도 `전체` 코드가 덮는 시도가 코드의 앞 두 자리와 다른 것이다.
_SIDOS_COVERED_BY_WHOLE = {
    "18000": ("05000", "18000"),
    "13000": ("18000",),
}


def _quoted(codes: tuple[str, ...]) -> str:
    return ", ".join(f"'{code}'" for code in codes)


def _sido(area: str) -> str:
    return f"(left({area}, 2) || '000')"


def seat_area_code_of(area: str) -> str:
    """참가제한지역 코드가 드는 자리 지역의 코드를 내는 SQL 식이다. 시군구로 나누는 도의 `전체`는 자리 하나가 아니라서 null이다."""
    elsewhere = " ".join(
        f"when '{code}' then '{seat}'" for code, seat in _SEAT_IN_OTHER_SIDO.items()
    )
    return f"""case {area} {elsewhere}
             else case when {_sido(area)} in ({_quoted(_SINGLE_SEAT_SIDOS)}) then {_sido(area)}
                       when {area} = {_sido(area)} then null
                       else {area} end
        end"""


def opens_in_seat(notice_area: str, seat_area: str) -> str:
    """참가제한지역 코드가 `notice_area`인 공고가 자리 지역 `seat_area`에 열리는지 묻는 조건이다. 두 인자는 코드 글을 내는 SQL 식이다.

    지역 코드가 없는 공고는 이 조건에 넣을 줄이 없어 어느 자리에도 열리지 않은 것이 된다(ADR 0156 결정 7).
    """
    covered = " ".join(
        f"when '{whole}' then array[{_quoted(sidos)}]"
        for whole, sidos in _SIDOS_COVERED_BY_WHOLE.items()
    )
    # 자리 하나에 들지 않는 도의 `전체`만 그 도의 모든 자리에 열린 것으로 본다.
    return f"""coalesce(
        {seat_area_code_of(notice_area)} = {seat_area},
        {_sido(seat_area)} = any(case {notice_area} {covered} else array[{notice_area}] end))"""
