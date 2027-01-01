---
id: OPS-SEAT-REGION-VALUES
status: active
canonical_for: seat-region-value-rollout-and-rollback-procedure
last_reviewed: 2027-01-01
review_trigger: account-seat-or-value-assignment-rule-change
---

# 자리 지역 값의 배포와 확인

고객 값은 계정이 든 자리의 지역에 열린 공고에만 나가고, 한 공고의 고객 사업장은 모두 서로 다른 금액을 받는다. 규칙과 까닭은
[ADR 0155](../adr/0155-values-only-in-account-seat-region-and-one-ticket-set-per-notice.md)가, 배정 표의 뜻은 [도메인과 데이터](../architecture/domain-and-data.md)가 소유한다.
이 문서는 처음 배포할 때의 순서와, 그 뒤 자리를 고칠 때 확인할 것을 적는다.

스위치는 없다. 서버를 배포하면 바로 모든 고객의 값이 이 규칙으로 바뀐다. **배포는 제품 책임자의 승인을 받은 뒤에 한다.** 코드 병합은 승인이 아니다.

## 1. 배포하기 전에 확인할 것

- [ ] **이용권이 있는 고객 계정이 모두 자리에 들어 있다.** 자리가 없는 계정은 모든 공고에서 값을 받지 못한다. 아래 조회에 줄이 남으면 배포하지 않는다.

      ```sql
      select pass.workspace_id, max(pass.ends_at) as pass_ends_at
      from app.account_pass pass
      join app.workspace workspace on workspace.workspace_id = pass.workspace_id and workspace.kind <> 'probe'
      where pass.canceled_at is null and pass.starts_at <= now() and pass.ends_at > now()
        and not exists (select 1 from app.account_seat seat where seat.workspace_id = pass.workspace_id and seat.removed_at is null)
      group by 1 order by 1;
      ```

- [ ] 계정마다 넣은 지역이 맞는지 운영자가 봤다. 그 지역이 들지 않은 공고에서는 값이 사라진다. 지난 12달에 넣은 공고의 지역은 `getOperatorBusinessAreas`가 보여 준다.
- [ ] **배정 표가 비어 있거나 `split-3` 줄만 있다.** 앞 버전 규칙의 줄이 있으면 배포하지 않고 까닭을 먼저 찾는다. 같은 공고의 번호를 저장하지 못해 그 공고의 값이 나가지 않는다.

      ```sql
      select rule_version, count(*) as assignments, max(assigned_at) as last_assigned_at
      from app.value_split_assignment group by rule_version;
      ```

- [ ] 활성 값 build의 K2 줄에 모두 목록이 있다. 아래 수가 0이어야 한다. 목록이 없는 줄의 업체가 든 계정은 그 공고에서 `계산 전`이다.

      ```sql
      select count(*) as without_list
      from mart.learned_pick_value value
      join mart.build build on build.build_id = value.build_id and build.mart_name = 'learned_pick_value' and build.status = 'active'
      where value.ticket_multiples is null;
      ```

- [ ] 활성 재생 성적의 K2 줄에도 목록이 있다. `k2_rounds`는 0보다 커야 한다. `suppliers_without_list`가 몇 회차 동안 줄지 않으면 재생 작업의 실패를 먼저 찾는다. 목록이 빠진 채로 배포하면 한 계정의
      사업장 둘 이상이 함께 넣은 지난 공고가 `계산 전`으로 남고 낙찰 수에서 빠진다. 목록이 채워지면 서버를 다시 띄우지 않아도 값이 보인다.

      ```sql
      select count(*) as k2_rounds,
             count(*) filter (where round.ticket_multiples is null) as without_list,
             count(distinct round.supplier_party_id) filter (where round.ticket_multiples is null) as suppliers_without_list
      from mart.value_model_score_round round
      join mart.build build on build.build_id = round.build_id and build.mart_name = 'value_model_score' and build.status = 'active'
      where round.model_id = 'k2';
      ```

- [ ] 결과와 홈의 `eatbid 추천` 낙찰 수가 배포 뒤 달라질 수 있다는 것을 제품 책임자가 안다. K2가 아닌 모델을 골랐던 달은 K2의 값으로 바뀌고, 한 계정의 사업장이 함께 넣은 공고는 낙찰을 한 번만 센다.

## 2. 배포하기

1. 공고 마감이 몰리는 오전은 피한다. 배포 전에 값을 본 공고에서는 그 값을 본 사업자번호만 마감까지 본 값을 유지하고, 나머지 사업장은 새 번호를 받는다. 전국 규칙 값만 본 공고는 값이 한 번 바뀔 수 있다.
2. 병합하고 릴리스를 낸다. 마이그레이션은 `app.value_split_assignment`에 부분 unique 색인 둘을 더하기만 한다.
3. 서버가 뜬 뒤 로그에 `past_split_warm_failed`가 없는지 본다. 있으면 일부 계정의 지난 공고를 미리 읽지 못해 첫 화면이 늦다. 값은 그대로 나온다.

## 3. 배포한 뒤 확인하기

1. 자리에 든 계정으로 그 지역의 공고를 연다. 사업장마다 다른 금액이 보이고, 상세·목록·확장이 같은 값이다.
2. 같은 계정으로 다른 지역의 공고를 연다. 분석은 보이고 값 칸에는 금액이 없다.
3. 배정이 쌓이는지 읽기 전용으로 본다. 첫 조회의 `rule_version`은 `split-3` 하나여야 한다. 둘째 조회는 한 줄도 없어야 한다. 줄이 있으면 부분 unique 색인이 사라진 것이다.

   ```sql
   select rule_version, count(*) as assignments, count(distinct auction_attempt_id) as notices, count(distinct business_number) as numbers,
          max(assigned_at) as last_assigned_at
   from app.value_split_assignment group by rule_version;

   select auction_attempt_id, base_amount, amount, count(*)
   from app.value_split_assignment where rule_version = 'split-3'
   group by 1, 2, 3 having count(*) > 1;
   ```

4. 결과 화면에서 지난 공고의 `eatbid 추천`과 낙찰이 홈, 공고 상세, 개찰일 화면에서 같은지 본다.
5. server의 5xx와 넣을 공고, 공고 상세의 응답 시간을 배포 전과 견준다(`pnpm ops:speed`). 로그에 `split` 재료의 읽기 실패가 있으면 번호를 읽거나 저장하지 못한 것이다. 그 공고는 다른 값을 대신 보이지 않고
   값이 없는 칸으로 남는다.

## 4. 자리를 고칠 때

- **새 계정을 넣으면** 그 지역의 열린 공고에서 바로 다음 번호를 받는다. 이미 번호를 받은 사업장의 값은 바뀌지 않는다.
- **자리에서 빼면** 그 지역의 열린 공고에서 값이 바로 사라진다. 이미 그 값을 보고 넣었을 수 있으므로 금액은 다른 사업장에 다시 주지 않는다. 다시 넣으면 같은 값이 나온다.
- 이웃 시군구라도 공고가 거의 다 함께 열리는 곳이 있다([ADR 0152](../adr/0152-operator-places-accounts-in-region-item-seats.md)의 `알려진 사실`). 그런 공고에서는 자리가 다른 고객도 번호를 함께 나눠 받는다.

## 5. 롤백

되돌리는 pull request를 병합하고 릴리스를 낸다. **`packages/db`와 `docs/architecture/generated`는 되돌리지 않는다.** 서버의 준비 검사는 데이터베이스의 마지막 마이그레이션이 자기가 아는 것과 같은지 본다.
앞 버전의 image를 그대로 다시 배포하거나 `packages/db`까지 되돌리면 새 서버가 준비 상태가 되지 않아 배포가 끝나지 않는다.

`<병합 커밋>`은 이 변경을 `main`에 합친 커밋이다.

```powershell
git revert --no-commit -m 1 <병합 커밋>
```

```powershell
git checkout HEAD -- packages/db docs/architecture/generated
```

- 되돌린 서버는 배정 표를 읽지 않고 사업장마다 자기 업체의 값을 낸다. 자리를 보지 않으므로 모든 지역의 공고에 값이 나온다.
- 같은 공고의 고객끼리 나눈 값이 아니라서, 그 사이 본 금액은 배포 뒤에 본 금액과 다를 수 있다. **이미 값을 보고 넣은 사용자에게는 화면의 값이 넣은 값과 달라 보인다.**
- 화면과 확장이 목록을 자리로 좁히기 시작한 뒤라면([#1648](https://github.com/Lamyzm/eat-bid-service/issues/1648)) 그 변경부터 되돌린다. 되돌린 서버는 그 요청에 400으로 답한다.
- 배정 기록은 남는다. 새 버전을 다시 배포하면 전에 받은 번호가 그대로 나온다. 롤백한 동안 앞 버전에서 업체 값을 처음 본 공고는 그 번호만 본 값을 유지한다.

## 6. 걸리는 시간

