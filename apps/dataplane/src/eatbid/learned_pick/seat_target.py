"""모듈 책임: 값을 만들 업체와 그 업체가 값을 받는 지역, 그리고 공고가 그 지역에 열리는지를 묻는 SQL을 한 곳에 적는다(ADR 0156 결정 1).

값은 계정이 든 자리의 지역에 열린 공고에만 나가므로 그 짝만 계산한다. 값을 계산하는 쪽과 빠진 값을 찾는 감시가 같은 문장을 읽어야 계산하지 않는
공고를 감시가 "값이 없다"고 알리지 않는다. 자리의 품목은 보지 않는다. 품목으로 막으면 품목이 비어 있는 공고의 값이 빠진다.

지역 규칙의 권위는 `packages/domain/src/geo/seat-area.ts`이고(ADR 0152 결정 4) 서버는 그것으로 값을 준다. 여기 SQL은 같은 규칙을 옮긴 것이다. 둘이 같은
답을 내는지는 `seat-area-cases.json`을 두 쪽 시험이 함께 읽어 확인한다. 규칙을 고치면 두 곳과 그 파일을 함께 고친다.

감시 회차도 읽으므로 numpy를 쓰는 모듈을 들이지 않는다.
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


def opens_in_seat(notice_area: str, seat_area: str) -> str:
    """참가제한지역 코드가 `notice_area`인 공고가 자리 지역 `seat_area`에 열리는지 묻는 조건이다. 두 인자는 코드 글을 내는 SQL 식이다.

    지역 코드가 없는 공고는 이 조건에 넣을 줄이 없어 어느 자리에도 열리지 않은 것이 된다(ADR 0156 결정 7).
    """
    elsewhere = " ".join(
        f"when '{area}' then '{seat}'" for area, seat in _SEAT_IN_OTHER_SIDO.items()
    )
    covered = " ".join(
        f"when '{whole}' then array[{_quoted(sidos)}]"
        for whole, sidos in _SIDOS_COVERED_BY_WHOLE.items()
    )
    # 시군구로 나누는 도의 `전체`는 자리 하나가 아니라서 null이고, 그때만 그 도의 모든 자리에 열린 것으로 본다.
    return f"""coalesce(
        case {notice_area} {elsewhere}
             else case when {_sido(notice_area)} in ({_quoted(_SINGLE_SEAT_SIDOS)}) then {_sido(notice_area)}
                       when {notice_area} = {_sido(notice_area)} then null
                       else {notice_area} end
        end = {seat_area},
        {_sido(seat_area)} = any(case {notice_area} {covered} else array[{notice_area}] end))"""


# 업체가 값을 받는 지역마다 한 줄이다. 업체는 이용권이 살아 있는 계정에 등록된 업체(`app.learned_pick_value_target`)이고, 지역은 그 계정이 지금 든
# 자리의 지역이다. 같은 업체가 여러 계정에 있으면 지역을 합친다. 자리가 없는 계정의 업체는 줄이 없다.
# `seated_since`는 그 지역의 값을 받기 시작한 때의 늦은 쪽 값이다. 감시가 회차 뒤에 생긴 대상을 놓친 것으로 세지 않게 한다.
SEAT_TARGETS_SELECT = """
    select target.supplier_party_id, area.code as area_code,
           min(greatest(target.target_since, seat.added_at)) as seated_since
      from app.learned_pick_value_target target
      join app.account_seat seat
        on seat.workspace_id = target.workspace_id and seat.removed_at is null
      join core.code_value area on area.code_value_id = seat.region_code_value_id
     group by target.supplier_party_id, area.code
"""
