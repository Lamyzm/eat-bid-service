"""모듈 책임: 값을 만들 업체와 그 업체가 값을 받는 지역을 묻는 SQL을 한 곳에 적는다(ADR 0156 결정 1).

값은 계정이 든 자리의 지역에 열린 공고에만 나가므로 그 짝만 계산한다. 값을 계산하는 쪽과 빠진 값을 찾는 감시가 같은 문장을 읽어야 계산하지 않는
공고를 감시가 "값이 없다"고 알리지 않는다. 자리의 품목은 보지 않는다. 품목으로 막으면 품목이 비어 있는 공고의 값이 빠진다. 공고가 그 지역에 열리는지는
`core/seat_area.py`의 규칙으로 묻는다.

감시 회차도 읽으므로 numpy를 쓰는 모듈을 들이지 않는다.
"""

from __future__ import annotations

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
