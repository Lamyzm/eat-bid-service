---
id: OPS-VALUE-SPLIT-SWITCH
status: active
canonical_for: value-split-switch-on-and-off-procedure
last_reviewed: 2026-12-31
review_trigger: value-split-switch-or-assignment-table-change
---

# 값 나누기를 켜고 끄는 절차

값 나누기는 server의 환경 변수 `EATBID_VALUE_SPLIT`이 `on`일 때만 동작한다. 켜면 두 가지가 함께 바뀐다. 고객 값은 `K2 → 전국 규칙` 둘로만 나오고, 한 묶음의 사업장들은 공고마다 서로 다른 값을 받는다.
규칙과 까닭은 [ADR 0148](../adr/0148-one-k2-value-list-per-notice-one-ticket-per-business-number.md)이, 배정 표의 뜻은
[도메인과 데이터](../architecture/domain-and-data.md)가 소유한다. 이 문서는 켜고 끄는 순서만 적는다.

**켜는 일은 운영 값이 바뀌는 일이라 제품 책임자의 승인을 받은 뒤에만 한다.** 코드 병합이나 배포는 승인이 아니다.

## 1. 켜기 전에 확인할 것

- [ ] **배정 표가 비어 있다.** 아래 조회에 옛 규칙(`split-1`)의 줄이 나오면 켜지 않고 까닭을 먼저 찾는다. 새 규칙은 그 줄을 읽지 않는데 순번과 금액의 유일 제약에는 함께 걸려, 같은 공고의 번호를 저장하지
      못하고 그 공고의 값이 나가지 않는다.

      ```sql
      select rule_version, count(*) as assignments, max(assigned_at) as last_assigned_at
      from app.value_split_assignment group by rule_version;
      ```

- [ ] 앞으로 넣을 공고에서 `값 보기`를 없앤 web이 운영에 배포됐다(ADR 0148 결정 8).
- [ ] 지난 공고의 `eatbid 추천`과 낙찰을 K2와 번호표로 내는 server와, 그 응답을 읽는 web이 운영에 배포됐다(결정 9). 그 전에 켜면 앞으로 받을 값과 지난 공고의 추천이 서로 다른 규칙에서 나온다.
- [ ] 다음 달에 개찰하는 공고를 계산하고 모형이 바뀌어도 목록을 유지하는 변경(#1572, 결정 2)이 켜는 날 병합될 준비가 됐다. 이 변경만은 미리 병합하지 않는다. 2절의 첫 단계다.
- [ ] 활성 값 build의 K2 줄에 모두 목록이 있다. 아래 수가 0이어야 한다. 목록이 없는 줄이 있으면 그 공고는 묶음 전체가 `계산 전`이다.

      ```sql
      select count(*) as without_list
      from mart.learned_pick_value value
      join mart.build build on build.build_id = value.build_id and build.mart_name = 'learned_pick_value' and build.status = 'active'
      where value.ticket_multiples is null;
      ```

- [ ] 활성 재생 성적의 K2 줄에도 모두 목록이 있다. `without_list`는 0이고 `k2_rounds`는 0보다 커야 한다. `k2_rounds`가 0이면 목록이 다 찬 것이 아니라 활성 재생 성적에 K2가 없는 것이다. 목록을 만드는
      재생 작업을 배포하면 5분 예약이 업체를 하나씩 다시 계산해 채운다. `suppliers_without_list`가 몇 회차 동안 줄지 않으면 재생 작업의 실패를 먼저 찾는다.

      ```sql
      select count(*) as k2_rounds,
             count(*) filter (where round.ticket_multiples is null) as without_list,
             count(distinct round.supplier_party_id) filter (where round.ticket_multiples is null) as suppliers_without_list
      from mart.value_model_score_round round
      join mart.build build on build.build_id = round.build_id and build.mart_name = 'value_model_score' and build.status = 'active'
      where round.model_id = 'k2';
      ```

      목록이 빠진 채로 켜면 사업장 둘 이상이 함께 넣은 지난 공고 가운데 그 목록이 필요한 공고는 함께 넣은 사업장 모두 `계산 전`이고, 홈과 결과의 낙찰 수에서 빠진다. 한 곳만 넣은 공고와 모두 번호를 받은 공고는 값이
      나온다. 목록이 채워지면 서버를 다시 띄우지 않아도 값이 보인다.

- [ ] 값을 고정하는 때를 옮길지 정했다(#1540). 켠 뒤에 옮기면 그 전에 정한 공고와 뒤에 정한 공고의 규칙이 다르다.
- [ ] 여러 계정에 등록된 번호의 묶음을 운영자 화면에서 봤다. 켠 뒤에 옮기면 그 뒤에 처음 정하는 공고부터 바뀐다.
- [ ] 사업장이 많은 계정으로 넣을 공고 한 쪽을 처음 읽을 때와 다시 읽을 때의 시간을 운영 자료로 쟀다. 처음 읽을 때는 번호를 정할 재료를 읽고 묶음 전원의 번호를 저장하므로 더 걸린다.
      합성 자료로는 `apps/server/fixtures/load/measure-ticket-values.ts`가 잰다.
- [ ] 같은 계정으로 홈과 결과 화면의 시간도 쟀다. 서버가 뜬 뒤 미리 읽기가 끝나지 않은 계정의 첫 요청은 지난 1년의 값을 모두 정하느라 늦다. 합성 자료로는
      `apps/server/fixtures/load/measure-past-tickets.ts`가 재고, 결과는 아래와 같다(2026-12-31, 개발 PC, 중앙값). 합성 자료는 공고마다 지역과 품목이 무작위라 투찰 횟수를 세는 몫이 커서, 운영의 첫 요청은 다를 수 있다.

      | 계정 | 화면 | 꺼짐 | 켜짐, 다시 읽을 때 | 켜짐, 미리 읽지 못한 첫 요청 |
      | --- | --- | --- | --- | --- |
      | 사업장 4곳, 공고 5,763건 | 홈 | 0.71초 | 0.78초 | 1.70초 |
      | 사업장 4곳, 공고 5,763건 | 결과 | 0.68초 | 0.69초 | 1.46초 |
      | 사업장 10곳, 공고 7,024건 | 홈 | 1.84초 | 1.89초 | 5.97초 |
      | 사업장 10곳, 공고 7,024건 | 결과 | 1.66초 | 1.88초 | 4.88초 |

      홈 요청 하나의 SQL은 끈 서버가 15개, 켠 서버가 18개다. 새로 개찰해 값을 아직 정하지 못한 공고가 있으면 23개다. 로그인을 다시 확인하는 요청은 세션과 사용자를 읽는 2개가 더 나가 최대 25개이고, operation 성능 기준의
      상한 25개와 같아 여유가 없다(#1586). 지난 값을 내는 화면의 SQL 수는 `apps/server/src/testing/past-value-split.integration.test.ts`가 이 경우까지 상한과 맞댄다. 켠 뒤에는 로그 `request_completed`의 `sqlStatements`로 본다.

- [ ] 확장의 지난 버전 사용자가 얼마나 남았는지 봤다. 지난 버전이 묻는 요청에도 번호표의 값이 나간다. 다만 켜기 전에 K2가 아닌 방식의 값을 본 공고는 지난 버전이 읽는 칸에 값이 없다.

## 2. 켜기

1. #1572의 pull request를 병합하고 릴리스를 낸다. 스위치와 같은 날에 한다. 병합하면 스위치가 꺼져 있어도 다음 달에 개찰하는 공고의 고객 값이 K2로 바뀐다. 배포한 뒤 값 작업의 정규 회차가 한 번 끝나기를 기다렸다가
   아래로 다음 달 공고에 값이 생겼는지 본다. 이 회차는 다음 달 공고를 한꺼번에 계산하므로 평소보다 오래 걸린다. 값이 생기기 전에 스위치를 켜면 그 공고들은 회차가 끝날 때까지 `계산 전`이다.
   마감이 12시간 안으로 남은 다음 달 공고가 있으면 그동안 `value-pending-near-deadline` 경보가 한 번 열릴 수 있고, 회차가 끝나면 닫힌다.

   ```sql
   select to_char(revision.opened_at at time zone 'Asia/Seoul', 'YYYY-MM') as opening_month,
          count(distinct value.auction_attempt_id) as notices_with_value
   from mart.learned_pick_value value
   join mart.build build on build.build_id = value.build_id and build.mart_name = 'learned_pick_value' and build.status = 'active'
   join core.auction_revision revision on revision.auction_revision_id = value.auction_revision_id
   group by 1 order by 1;
   ```

2. `infra/envs/prod/patches/server-secret-env.patch.yaml`의 `server` 컨테이너 `env`에 한 줄을 더하는 pull request를 연다. 값은 정확히 `on`이다. `true`나 `1`은 꺼진 것으로 읽는다.

   ```yaml
   - name: EATBID_VALUE_SPLIT
     value: "on"
   ```

3. 병합한 뒤 릴리스를 낸다. 운영은 릴리스가 `deploy/prod`를 옮길 때만 바뀐다. `kubectl set env`로 켜지 않는다. Argo CD가 되돌리고, 누가 언제 켰는지도 남지 않는다.
4. 공고 마감이 몰리는 오전은 피한다. 켜기 전에 업체 값을 본 공고는 마감될 때까지 본 값을 그대로 보이고 번호를 주지 않는다. 그래서 켠 날에는 번호를 받은 공고와 받지 않은 공고가 섞여 있다.
   전국 규칙 값만 본 공고는 번호를 받으므로 그 공고의 값은 한 번 바뀔 수 있다.

## 3. 켠 뒤 확인하기

1. 사업장이 둘 이상인 계정으로 넣을 공고를 연다. 켠 뒤에 올라온 공고는 목록에서 바로 사업장마다 다른 금액이 보인다. 상세를 열어도, 목록으로 돌아와도 같은 값이다.
2. 같은 공고를 확장에서 연다. 로그인한 사업장의 값이 상세와 같다.
3. 사업장이 하나인 계정의 목록에도 값이 바로 보인다. 그 번호의 묶음에 다른 사업장이 없으면 자기 K2와 같은 값이다.
4. 배정이 쌓이는지 읽기 전용으로 본다. 첫 조회의 `rule_version`은 `split-2` 하나여야 한다. 둘째 조회의 수는 늘 0이어야 한다. 이 수는 unique 제약이 막고 있어서, 0이 아니면 제약이 사라진 것이다.

   ```sql
   select rule_version, count(*) as assignments, count(distinct workspace_id) as groups, count(distinct business_number) as numbers,
          max(assigned_at) as last_assigned_at
   from app.value_split_assignment group by rule_version;

   select count(*) as same_amount
   from (
     select 1 from app.value_split_assignment
     group by workspace_id, auction_attempt_id, base_amount, amount
     having count(*) > 1
   ) duplicated;
   ```

5. 결과 화면에서 사업장 둘 이상이 함께 넣은 지난 공고를 본다. `eatbid 추천`의 금액이 사업장마다 다르고 낙찰은 많아야 한 곳이다. 홈, 공고 상세, 개찰일 화면에서도 같은 값과 같은 낙찰이다. 켠 뒤에는 `eatbid 추천`의
   낙찰 수가 달라진다. 한 공고를 여러 번 세던 것이 한 번이 되고, 선정이 K2가 아니던 달은 K2의 값으로 바뀌며, K2가 없는 달은 `계산 전`이라 세지 않는다.
6. server를 새로 띄운 뒤 로그에 `past_split_warm_failed`가 없는지 본다. 있으면 일부 계정이나 모든 계정이 지난 공고를
   미리 읽지 못해 첫 화면이 늦다. 로그에 계정 번호는 남지 않는다. 값은 그대로 나온다.
7. server의 5xx와 넣을 공고, 공고 상세의 응답 시간이 켜기 전과 비슷한지 본다. 로그에 `split` 재료의 읽기 실패가 있으면 번호를 읽거나 저장하지 못한 것이다. 그 공고는 다른 값을 대신 보이지 않고
   값이 없는 칸으로 남는다.

## 4. 끄기

2절 2단계에서 더한 줄을 지우는 pull request를 열어 병합하고 릴리스를 낸다. 급하면 켜기 전 릴리스로 롤백한다. 그 릴리스의 배포 설정에는 켜는 줄이 없어 함께 꺼진다.

- 끄면 모든 화면과 확장이 나누기 전 값으로 돌아간다. 고객 값의 순서도 업체마다 달마다 고른 모델로 돌아간다. 지난 공고의 `eatbid 추천`과 낙찰 수도 나누기 전 숫자가 된다. **이미 배정받은 값을 보고 넣은 사용자에게는 화면의 값이 넣은 값과 달라 보인다.** 끄기 전에 이 사실을 알릴지 정한다.
- 배정 기록은 지우지 않는다. 다시 켜면 남아 있는 배정을 읽어 전에 받은 값이 그대로 나온다.
