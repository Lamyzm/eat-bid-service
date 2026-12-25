---
id: OPS-VALUE-SPLIT-SWITCH
status: active
canonical_for: value-split-switch-on-and-off-procedure
last_reviewed: 2026-12-25
review_trigger: value-split-switch-or-assignment-table-change
---

# 값 나누기를 켜고 끄는 절차

값 나누기는 server의 환경 변수 `EATBID_VALUE_SPLIT`으로 켠다. 값이 나누는 범위다.

| 값 | 나누는 범위 | 값을 주는 때 | 규칙과 까닭 |
|---|---|---|---|
| 없음 | 나누지 않는다 | | |
| `on` | 한 계정의 사업장끼리 | 공고를 열 때 | [ADR 0142](../adr/0142-opened-businesses-in-one-account-get-different-values.md) |
| `notice` | 같은 공고에서 값을 받는 모든 사업장 | `값 받기`를 누를 때 | [ADR 0147](../adr/0147-values-differ-across-all-businesses-of-a-notice.md) |

배정 표의 뜻은 [도메인과 데이터](../architecture/domain-and-data.md)가 소유한다. 이 문서는 켜고 끄는 순서만 적는다. 1~4절은 `on`의 절차이고, `notice`에서 다른 것은 5절에 있다.

**켜는 일은 운영 값이 바뀌는 일이라 제품 책임자의 승인을 받은 뒤에만 한다.** 코드 병합이나 배포는 승인이 아니다.

## 1. 켜기 전에 확인할 것

- [ ] 넣을 공고와 학교의 지금 열린 공고가 `값 보기`를 세우는 web이 운영에 배포됐다(#1399).
- [ ] 공고 상세의 지역 공고와 지역 분석의 지금 열린 공고도 `값 보기`를 세우는 web이 운영에 배포됐다(#1413). 그 전에 켜면 두 곳이 열지 않은 공고를 `계산 전`으로 잘못 말한다.
- [ ] 사업장이 많은 계정으로 넣을 공고를 여러 쪽 이어 읽고 창을 오갈 때의 응답 시간을 쟀다. 열지 않은 공고가 남은 쪽은 돌아올 때마다 다시 읽는다.
- [ ] 옛 심화 분석 화면을 지운 web이 운영에 배포됐다(#1185). 그 화면은 열지 않은 공고를 `계산 전`으로 잘못 말한다.
- [ ] 지난 공고의 `eatbid 추천`과 낙찰도 나눈 값으로 내는 server가 운영에 배포됐다(#1416). 그 전에 켜면 앞으로 받을 값은 사업장마다 다른데, 지난 공고는 셋이 같은 값으로 모두 낙찰한 것으로 센다.
- [ ] 그 server와 같은 계약을 쓰는 web도 운영에 배포됐다. 나눈 응답의 계산 판은 32자를 넘어, 32자까지만 받는 옛 web은 결과 화면을 읽지 못한다.
- [ ] 공고 상세의 지난 공고에서 `추천` 줄이 `selected-source`를 읽는 web이 운영에 배포됐다(#1406의 3번). 그 전에 켜면 그 줄은 고른 방식의 나누지 않은 값을, 같은 화면의 낙찰 수는 나눈 값을 보인다.
- [ ] 확장의 지난 버전 사용자가 얼마나 남았는지 봤다. 값을 칸으로 읽지 못하는 옛 확장은 나눈 공고의 값을 받지 못한다.
- [ ] 배정 표가 비어 있거나, 전에 켰던 기록이 남아 있다면 그 까닭을 안다(3절의 조회).

## 2. 켜기

1. `infra/envs/prod/patches/server-secret-env.patch.yaml`의 `server` 컨테이너 `env`에 한 줄을 더하는 pull request를 연다. 값은 정확히 `on`이다. `true`나 `1`은 꺼진 것으로 읽는다.

   ```yaml
   - name: EATBID_VALUE_SPLIT
     value: "on"
   ```

2. 병합한 뒤 릴리스를 낸다. 운영은 릴리스가 `deploy/prod`를 옮길 때만 바뀐다. `kubectl set env`로 켜지 않는다. Argo CD가 되돌리고, 누가 언제 켰는지도 남지 않는다.
3. 공고 마감이 몰리는 오전은 피한다. 이미 업체 값을 본 공고는 마감될 때까지 나누지 않으므로 켠 날에는 나눈 공고와 나누지 않은 공고가 섞여 있다.

## 3. 켠 뒤 확인하기

1. 사업장이 둘 이상인 계정으로 넣을 공고를 연다. 켠 뒤 처음 보는 공고에 `값 보기`가 선다. 누르면 상세의 사업장마다 금액이 다르고, 목록으로 돌아오면 같은 값이 보인다.
2. 같은 공고를 확장에서 연다. 로그인한 사업장의 값이 상세와 같다.
3. 사업장이 하나인 계정의 목록에는 `값 보기`가 없고 값이 바로 보인다.
4. 배정이 쌓이는지 읽기 전용으로 본다. 둘째 줄의 수는 늘 0이어야 한다. 이 수는 unique 제약이 막고 있어서, 0이 아니면 제약이 사라진 것이다.

   ```sql
   select count(*) as assignments, count(distinct workspace_id) as accounts, max(assigned_at) as last_assigned_at
   from app.value_split_assignment;

   select count(*) as same_amount
   from (
     select 1 from app.value_split_assignment
     group by workspace_id, auction_attempt_id, base_amount, amount
     having count(*) > 1
   ) duplicated;
   ```

5. 결과 화면에서 사업장 둘 이상이 함께 넣은 지난 공고를 본다. `eatbid 추천`의 금액이 사업장마다 다르고 낙찰은 많아야 한 곳이다. 켠 뒤에는 사업장이 둘 이상인 계정의 `eatbid 추천`
   낙찰 수가 줄어들 수 있다. 한 공고를 여러 번 세던 것이 한 번이 되기 때문이다.
6. server를 새로 띄운 뒤 로그에 `past_split_warm_failed`가 없는지 본다. 있으면 일부 계정이나 모든 계정이 지난 공고를
   미리 읽지 못해 첫 화면이 늦다. 로그에 계정 번호는 남지 않는다. 값은 그대로 나온다.
7. server의 5xx와 공고 상세 응답 시간이 켜기 전과 비슷한지 본다. 배정하지 못한 공고는 다른 값을 대신 보이지 않고 값이 없는 칸으로 남는다.

## 4. 끄기

2절에서 더한 줄을 지우는 pull request를 열어 병합하고 릴리스를 낸다. 급하면 켜기 전 릴리스로 롤백한다. 그 릴리스의 배포 설정에는 켜는 줄이 없어 함께 꺼진다.

- 끄면 모든 화면과 확장이 나누기 전 값으로 돌아간다. 지난 공고의 `eatbid 추천`과 낙찰 수도 나누기 전 숫자가 된다. **이미 배정받은 값을 보고 넣은 사용자에게는 화면의 값이 넣은 값과 달라 보인다.** 끄기 전에 이 사실을 알릴지 정한다.
- 배정 기록은 지우지 않는다. 다시 켜면 남아 있는 배정을 읽어 전에 받은 값이 그대로 나온다.

## 5. 공고 전체로 나누기(`notice`)

`on`을 거치지 않고 바로 켜도 된다. 1절의 조건은 그대로이고, 아래를 더 확인한다.

- [ ] `값 받기` 단추가 있는 web이 운영에 배포됐다. **그 전에 켜면 모든 고객의 화면에서 값이 사라진다.** 단추가 없는 화면은 받지 않은 공고를 `계산 전`으로 보인다.
- [ ] `값 받기` 단추가 있는 확장이 배포됐고, 지난 버전 사용자가 얼마나 남았는지 봤다. 옛 확장은 값을 받을 방법이 없다.
- [ ] 먼저 받은 쪽이 더 좋은 값을 받는다는 안내를 정했다([PDR-0045](../product/decisions/0045-every-customer-gets-a-different-value.md)의 `켜기 전에 정할 것`).
- [ ] 지난 기록이 모자란 고객에게 알릴지 정했다. 지금 보이는 전국 규칙 값이 켜는 날 사라지고, `값 받기`를 누르면 다른 금액이 나온다. 이미 넣은 금액과 다를 수 있다.
- [ ] 지역 목록을 다 만드는 데 걸리는 시간과 그때의 메모리를 운영에서 쟀다. server가 뜬 뒤 한 번 만든다.

켜는 법은 2절과 같고 값만 `notice`다. 켠 뒤에는 3절의 2번과 4~7번에 더해 아래를 본다. 3절 1번과 3번은 `on`에서만 맞다. `notice`에서는 사업장이 하나인 계정도 눌러야 값을 본다.

1. 서로 다른 계정 둘에서 같은 공고의 `값 받기`를 누른다. 금액이 다르고, 어느 쪽 화면에도 다른 고객이나 순서에 관한 말이 없다.
2. 누르지 않고 화면을 다시 읽거나 목록을 훑어도 배정 수가 늘지 않는다.
3. 같은 금액이 없는지 읽기 전용으로 본다. 둘 다 0이어야 한다. `shared`는 같은 사업자번호가 두 계정에서 같은 값을 받은 것이라 뺀다.

   ```sql
   select count(*) as same_amount
   from (
     select 1 from app.value_split_assignment
     where split_scope = 'notice' and reason <> 'shared'
     group by auction_attempt_id, base_amount, amount
     having count(*) > 1
   ) duplicated;

   select count(*) as shared_with_other_number
   from app.value_split_assignment shared
   join app.registered_business shared_business on shared_business.registered_business_id = shared.registered_business_id
   where shared.split_scope = 'notice' and shared.reason = 'shared'
     and not exists (
       select 1 from app.value_split_assignment first
       join app.registered_business first_business on first_business.registered_business_id = first.registered_business_id
       where first.auction_attempt_id = shared.auction_attempt_id and first.base_amount = shared.base_amount
         and first.amount = shared.amount and first.value_split_assignment_id <> shared.value_split_assignment_id
         and first_business.business_number = shared_business.business_number
     );
   ```

4. 로그에 `area_value_list_warm_failed`가 없는지 본다. 있으면 그 지역에서 `값 받기`를 처음 누른 고객이 목록을 만드는 동안 기다린다. 값은 그대로 나온다.

끄는 법은 4절과 같다. `notice`에서 `on`으로 옮기면 전에 받은 값은 그대로 나오고, 새로 여는 공고부터 한 계정 안에서만 나눈다.
