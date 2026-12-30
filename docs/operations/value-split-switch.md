---
id: OPS-VALUE-SPLIT-SWITCH
status: active
canonical_for: value-split-switch-on-and-off-procedure
last_reviewed: 2026-12-25
review_trigger: value-split-switch-or-assignment-table-change
---

# 값 나누기를 켜고 끄는 절차

값 나누기는 server의 환경 변수 `EATBID_VALUE_SPLIT`이 `on`일 때만 동작한다. 켜면 사업장이 둘 이상인 계정은 공고를 열 때 사업장마다 서로 다른 값을 받는다.
규칙과 까닭은 [ADR 0142](../adr/0142-opened-businesses-in-one-account-get-different-values.md)가, 배정 표의 뜻은
[도메인과 데이터](../architecture/domain-and-data.md)가 소유한다. 이 문서는 켜고 끄는 순서만 적는다.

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
