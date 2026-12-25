# 0146 — 계정의 사업장 칸 수는 이용권 발급과 한 transaction에서 정하고, 칸을 넘은 등록은 막지 않고 운영 사건으로 남긴다

- Status: Accepted
- Date: 2026-12-25
- Supersedes: [0116](0116-seat-taken-with-pass-and-scopes-values.md)
- 대체 범위: ADR 0116은 전부다. 이용권과 함께 자리를 쓰고 값을 자리의 공고로 좁히는 구조는 만들지 않는다.
  - 부분 대체: [ADR 0094](0094-operator-tasks-derived-and-operator-records-append-only.md) 결정 5 가운데 한 자리 한 업체 강제와 자리 지도를 #657에 맡긴 문장. 지역당 고객은 0094대로 함께 넣은 공고로 재고, 이 ADR의 지역별 받을 사업장 수를
    함께 본다.
- 보충: [ADR 0089](0089-account-pass-gates-values.md) 결정 2(발급이 칸 수도 정한다)와 결정 10(운영 사건에 칸 초과를 더한다). [ADR 0118](0118-every-registered-business-gets-its-own-value.md) 결정 1은 그대로다.
- 관련 작업: [#1445](https://github.com/Lamyzm/eat-bid-service/issues/1445), [#1435](https://github.com/Lamyzm/eat-bid-service/issues/1435), 제품 결정
  [PDR-0044](../product/decisions/0044-customer-is-an-account-with-business-slots.md)
- 승인: 사장님 2026-12-25 결정(총괄 전달)

## Context

이용권은 계정마다 하나지만 계정이 몇 곳까지 쓰기로 했는지를 저장하는 곳이 없다. 모든 계정이 상한 50곳(`maxRegisteredBusinesses`)까지 등록할 수 있고, 약속보다 많이 등록해도 아무 기록이 남지 않는다. 지역마다 고객을 몇 곳 받을지도
저장된 값이 없다.

제약이 넷 있다.

1. 배포만으로 막히거나 달라지는 고객이 없어야 한다. 등록된 사업장은 모두 값을 받는다.
2. 만료일과 칸 수 가운데 하나만 저장되는 일이 없어야 한다.
3. 공개 응답은 `strictObject`라, 기존 응답에 key를 더하면 배포 사이의 옛 화면이 응답을 거절한다.
4. 서버는 텔레그램 토큰도 스케줄러도 갖지 않는다. 알림은 15분 감시가 사건 표를 읽어 보낸다(ADR 0089 결정 10).

## Decision

1. **칸 수는 추가 전용 표 `app.account_business_slot_change`에 둔다.** 한 줄은 (계정, 칸 수, 바꾼 사람, 때)이고, 지금 값은 그 계정의 가장 나중 줄이다. 줄이 없으면 `정하지 않음`이다.
   - 칸 수는 1~50이다. 위쪽은 등록 상한과 같다. 등록된 사업장 수보다 적은 값도 받는다.
   - 바꾸기 전 값은 저장하지 않고 바로 앞 줄에서 읽는다. 같은 값을 다시 저장하면 줄을 더하지 않는다.
   - 배포는 이 표를 채우지 않는다. 이미 켜진 계정은 운영자가 정할 때 첫 줄이 생긴다.
   - 이용권과 함께 정하는 값이므로 `entitlement` 모듈이 갖는다. 읽는 SQL은 `entitlement/shared/business-slots`에 한 벌만 둔다. 등록을 맡은 `account` 모듈은 다른 표를 읽을 때처럼 표를 직접 읽는다.
2. **이용권을 새로 주는 줄(`granted`)을 쓸 때 칸 수를 같은 transaction에서 정한다.** 계정 행을 `FOR UPDATE`로 잠근 지금의 이용권 transaction을 그대로 쓴다. 한쪽이 실패하면 둘 다 남지 않는다.

   | 요청 | 이미 정한 칸 수가 없을 때 | 이미 있을 때 |
   |---|---|---|
   | `grantAccountPass`에 `businessSlots`가 있음 | 그 값 | 그 값(같으면 줄 없음) |
   | `grantAccountPass`에 없음 | 등록된 사업장 수, 0곳이면 1 | 그대로 |
   | 끝난 계정의 `extendAccountPass`(기록은 발급) | 등록된 사업장 수, 0곳이면 1 | 그대로 |
   | 이용 중인 계정의 연장, 일괄 연장, 취소, 해지 | 건드리지 않음 | 건드리지 않음 |

   `businessSlots`는 `grantAccountPass` 요청에만 더하는 선택 필드다. 옛 화면은 보내지 않으므로 서버가 먼저 배포돼도 지금 요청이 그대로 통한다. 이용권 응답에는 칸 수를 싣지 않는다(제약 3).
   취소와 해지는 칸 수를 되돌리지 않는다. 다시 켤 때 지난번 칸 수가 처음 값이 된다.
3. **칸 수를 읽고 바꾸는 operation을 따로 둔다.** `getOperatorBusinessSlots`와 `setOperatorBusinessSlots`는 `operator/customers/:workspaceId/business-slots`에서 지금 칸 수, 등록된 사업장 수, 바꾼 기록을 낸다.
   바꾸기는 계정 행을 잠그고 한다. 등록과 줄을 세워야 등록이 읽은 칸 수와 저장된 칸 수가 어긋나지 않는다.
4. **칸을 넘은 등록은 `app.operator_event`의 `business_slots_exceeded` 한 줄로 남긴다.** 등록 transaction 안에서, 등록을 마친 수가 칸 수보다 크면 쓴다. 등록의 결과와 응답은 바꾸지 않는다.
   - 줄에는 그 순간의 등록된 사업장 수(`active_business_count`)와 칸 수(`business_slots`)만 담는다. 두 열은 이 종류에만 있고 둘 다 있어야 한다. 상호, 사업자번호 앞자리, 같은 번호를 가진 다른 고객은 이 종류에 담지 않는다. 앞의 두 열은 비우고, 뒤의 열은 비울 수 없는 배열이라 기본값인 빈 배열로 둔다(DB check).
   - 칸을 넘은 채로 한 곳을 더 등록할 때마다 한 줄이다. 칸 수를 정하지 않은 계정은 남기지 않는다. 칸 수를 줄여서 넘은 것도 남기지 않는다. 운영자가 스스로 한 일이다.
5. **보내기는 감시가 고객마다 묶어서 한 통으로 한다.** 서버와 다른 PR로 낸다. 감시는 아직 보내지 않은 줄을 고객마다 모아 가장 나중 줄의 숫자로 한 통을 보내고, 묶은 줄마다 `monitoring.notification`에 같은 `sent_at`의 행을 남긴다(ADR 0054
   관례). 마지막 등록에서 5분이 지난 고객만 보내, 감시 회차 사이에 걸친 연속 등록이 두 통으로 나뉘지 않게 한다.
   - `monitoring.notification`의 두 check는 이 변경이 먼저 넓힌다. 알림 종류에 `slots_exceeded`가 들고, 사건 번호는 새 고객과 칸 초과 행에 반드시 붙는다. 종류 이름은 열이 16자라 사건 이름과 다르다. 보내는 코드와 함께 넓히면, 마이그레이션이 잠금을 기다리는 동안 새 감시가 옛 DB에서 돌아 보낸 통을 원장에
     적지 못하고 같은 알림을 15분마다 다시 보낸다. 옛 감시가 쓰는 행은 새 check를 모두 통과한다.
6. **지역마다 받을 사업장 수는 추가 전용 표 `app.eligibility_area_capacity_change`에 둔다.** 한 줄은 (eaT 참가제한지역 code value, 받을 수, 바꾼 사람, 때)이고 지금 값은 그 지역의 가장 나중 줄이다. 줄이 없으면 기본 5다.
   - 기본값은 서버의 `area-capacity` 기능이 상수 하나로 갖고 응답에 싣는다. 응답은 운영자가 정한 지역과 기본값을 나눠 보인다. 지금 쓰는 수와 같은 수를 저장하면 줄을 더하지 않는다.
   - 받을 수는 1~50이다. 경로의 코드가 참가제한지역 체계의 값이 아니면 404다. core 표를 가리키는 FK는 두지 않는다(백필 투영의 잠금과 부딪힌다).
   - `listOperatorAreaCapacities`는 정한 지역과 바꾼 기록을, `setOperatorAreaCapacity`는 지역 하나를 바꾼 뒤 같은 모양을 낸다. 한 지역을 바꾸는 요청은 지역 번호로 잡는 advisory lock으로 줄을 세운다. 잠글 행이 없는 첫 저장도 같은 규칙으로 막는다.
7. **지역별 고객 사업장 수와 남은 자리는 저장하지 않고 읽을 때 센다.** 세는 읽기, 고객 목록의 칸 수와 `칸 초과` 거르기는 화면을 만들기 전에 다음 서버 PR이 더한다. 새 key는 opt-in query나 새 operation으로 낸다(제약 3).
8. **옛 자리 표는 지우지 않는다.** `market_seat`, `market_seat_event`, `seat_business_claim`, `auction_amount_assignment`는 남긴다. 판정에 쓰지 않는 것은 ADR 0089 결정 3 그대로다. 자리를 쓰는 옛 운영자 API(`operator/market-seats`)는 부르는 화면이 없고, 걷어내는 일은
   [#759](https://github.com/Lamyzm/eat-bid-service/issues/759)가 맡는다.

## Consequences

- 표 둘과 `operator_event`의 열 둘이 생기고, 사건 종류 check에 종류 하나가 더해진다. 옛 서버가 쓰는 줄은 새 check를 모두 통과하므로 옛 서버와 새 DB가 함께 돌아도 된다. 새 서버는 새 표가 있어야 등록과 발급이 되므로 마이그레이션이 먼저다(지금 배포 순서와 같다).
- 등록 transaction에 칸 수를 읽는 조회가 하나 늘어난다. 계정 하나의 가장 나중 줄이라 `(workspace_id, account_business_slot_change_id)` 색인 하나로 끝난다.
- 이 서버가 배포되고 옛 화면이 남아 있는 동안 계정을 켜면 칸 수가 등록된 사업장 수로 정해진다. 그 뒤 고객이 더 등록하면 사건이 남는다. 이미 켜져 있던 계정에는 생기지 않는다.
- 감시가 배포되기 전에 남은 사건은 감시가 처음 돌 때 최근 7일치만 보낸다(새 고객 알림과 같은 창).

## Rejected alternatives

- **`app.workspace`에 칸 수 열을 둔다.** 누가 언제 바꿨는지 남기려면 이력 표가 따로 필요하고, 같은 사실이 두 곳에 놓인다.
- **`app.account_pass` 줄에 칸 수를 둔다.** 칸 수를 바꿀 때마다 이용권 줄을 고쳐야 하고, 연장한 줄과 지금 줄의 칸 수가 다르면 어느 쪽이 맞는지 정해야 한다.
- **칸 수를 `account` 모듈이 갖는다.** 이용권 transaction이 `account`의 내부를 새로 import해야 한다. 모듈 사이 내부 import는 늘리지 않는다(ADR 0131 결정 5).
- **이용권 응답에 칸 수를 싣는다.** 배포 사이의 옛 화면이 strict 응답을 거절한다.
- **서버가 등록 요청에서 바로 텔레그램을 보낸다.** 토큰과 재시도가 서버로 들어오고, 등록이 외부 응답을 기다린다(AGENTS 9).
- **칸 초과를 사건으로 남기지 않고 감시가 등록 수와 칸 수를 비교한다.** 감시 역할에 사업장과 칸 수 표를 열어 줘야 한다. 사건 표 하나만 읽는다는 ADR 0089 결정 10의 경계가 무너진다.
- **받을 수를 설정 파일이나 상수로 둔다.** 운영자가 화면에서 바꿀 수 없고 바꾼 사람이 남지 않는다.
