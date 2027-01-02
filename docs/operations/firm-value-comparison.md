---
id: OPS-FIRM-VALUE-COMPARISON
status: active
canonical_for: firm-value-comparison-load-and-removal-procedure
last_reviewed: 2027-01-02
review_trigger: firm-value-comparison-table-or-value-model-monthly-training-change
---

# 업체 값 비교를 넣고 빼는 절차

업체마다 같은 공고에서 센 실제 낙찰과 추천값의 재생 낙찰을 운영자 화면에 싣는 절차다. 표의 뜻과 까닭은
[ADR 0162](../adr/0162-firm-value-comparison-publication.md)가 소유한다.

**운영에 넣는 일은 제품 책임자의 승인을 받은 뒤에만 한다.** CSV는 저장소 밖에 두고, 파일과 그 안의 수치, 업체 번호를 저장소, issue, PR에 적지 않는다.

## 1. 입력

머리줄이 있는 CSV이고 업체 하나의 개찰 달 하나가 한 줄이다. 셈한 공고가 없는 달은 줄을 두지 않는다.

| 열 | 뜻 |
|---|---|
| `supplier_party_id` | `core.supplier_party`의 번호 |
| `month` | 개찰 달(KST), `2026-11` 꼴 |
| `compared` | 업체가 넣은 공고 가운데 추천값을 셈할 수 있었던 공고 수(1 이상). 기초금액 대비 하한율×1.03보다 높게 쓴 투찰은 뺀다 |
| `actual` | 그 공고들 안의 실제 낙찰 수 |
| `replay` | 같은 공고에 추천값을 넣었다면 낙찰이었을 수 |
| `expected` | 같은 공고의 기대 낙찰 수(소수) |

## 2. 넣기

스크립트만 파드에 복사하고 CSV는 표준 입력으로 흘린다. CSV는 파드에 남지 않는다.

```bash
MSYS_NO_PATHCONV=1 kubectl --context eatbid-prod -n eatbid exec -i deployment/postgres -- \
  sh -c 'cat > /tmp/firm-value-comparison-load.sql' < docs/operations/firm-value-comparison-load.sql
MSYS_NO_PATHCONV=1 kubectl --context eatbid-prod -n eatbid exec -i deployment/postgres -- \
  psql -U eatbid -d eatbid -v from_month=<첫 달> -v through_month=<끝 달> -v model_version=<모델 버전> -v computed_at=<셈한 시각> \
  -f /tmp/firm-value-comparison-load.sql < <저장소 밖 CSV 경로>
```

중복, 모르는 업체 번호, 기간 밖의 달, 범위 위반이 한 줄이라도 있으면 까닭과 줄 수를 알리고 아무것도 넣지 않는다. 성공하면 발행 번호, 줄 수, 업체 수를 출력한다.
줄 수가 CSV의 자료 줄 수와 같은지 확인한다.

화면은 가장 나중에 넣은 발행 하나만 읽는다. 같은 기간과 모델 버전을 다시 넣으면 새 발행이 생기고 앞 발행은 남는다.

## 3. 빼기

발행 하나를 지우면 그 줄도 함께 지워지고, 화면은 그 앞 발행을 읽는다.

```sql
select comparison_build_id, from_month_kst, through_month_kst, model_version, computed_at, published_at, row_count
  from mart.firm_value_comparison_build order by published_at desc;
delete from mart.firm_value_comparison_build where comparison_build_id = <발행 번호>;
```

## 4. 다시 셈하는 때

월 학습으로 모델이 바뀌면 다시 셈해 넣는다. 자동으로 넣는 작업은 아직 없다.
