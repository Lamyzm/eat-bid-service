---
id: OPS-VALUE-CHECK-REPLAY
status: active
canonical_for: value-check-replay-model-archive-and-waiting-target-response
last_reviewed: 2026-12-31
review_trigger: value-check-replay-job-or-score-mart-change
---

# 확인 대상 재생 운영

운영자가 고객이 아닌 업체 하나를 "확인 대상"으로 넣으면 몇 분 안에 그 업체의 지난 12달 성적(실제 값 대 B0·K2·V6)이
`mart.value_model_score`에 오른다. 값을 받는 등록 업체는 넣지 않아도 저절로 성적 대상이고, 달이 넘어가면 업체마다 한 번씩 다시 매긴다.
결정은 [ADR 0090](../adr/0090-value-models-behind-one-port.md) 결정 6과 [ADR 0123](../adr/0123-value-model-firm-month-score-in-dataplane-replay.md)이 소유하고, 표의 뜻은
[도메인과 데이터](../architecture/domain-and-data.md), 쓰기 경계는 [수집 쓰기 지도](../architecture/ingestion-write-map.md)가 소유한다.
이 문서는 운영자가 할 일과 막혔을 때 보는 순서만 적는다.

## 1. 흐름 한 장

1. 운영자가 운영 API(`POST /api/v1/operator/value-check-targets`)로 사업자번호와 까닭을 넣는다. 서버는 번호를 업체 하나에 잇지
   못하면(관측 안 됨·둘 이상) 넣지 않고 이유를 돌려준다.
2. 5분마다 도는 `eatbid-value-check-replay`(2·7·12…분)가 계산할 업체 하나를 집는다. 성적이 없거나, 끝 달이 지난 달보다 앞서거나, 재생 규칙 판이
   다르거나, K2 공고 줄에 값 목록이 빠진 업체이고, 가장 먼저 대상이 된 업체부터다. 같은 업체가 확인 대상이면서 값 받는 업체여도 성적은 하나다(키는 업체).
3. 회차는 지난 18달 core를 한 스냅숏으로 읽고, 달마다 업체가 실제로 낸 하한 90% 공고를 지금 서버 계산식(B0), V6(서버와 같은 실험실
   동결본), 그 달의 K2 모형으로 다시 굴린다. K2로 값을 낸 공고에는 값 20개의 목록도 만든다(ADR 0148 결정 9). 결과는 앞 성적 build의 다른 업체 줄과 함께 새 성적 build로 물린다.
4. 운영 화면의 확인 대상 줄은 대기 → 계산 중 → 끝(또는 실패)으로 바뀐다. 상태는 app에 적지 않고 성적 build 원장에서 읽는다.

빼면 다음 회차가 그 대상 줄을 옮기지 않은 새 build를 물린다.

**재생 규칙 판이 오른 이미지를 배포하면 모든 대상 업체를 다시 계산한다.** 회차마다 한 업체씩이다. 그달의 계산이 `CONFIGURATION`으로 실패해 있던 업체만 저절로 집히지 않으므로 3절대로 다시 넣는다. 옛 성적은 그 업체 차례가 올 때까지 그대로 보인다. 회차는 `eatbid-mart-build` mutex를 쥐므로 그동안 같은
mutex를 쓰는 값 계산과 월 학습은 도는 회차 하나가 끝나기를 기다린다. 기다리는 일 가운데서는 priority가 높은 쪽이 먼저 돈다.

## 2. 처음 한 번: 연구 달별 K2 모형 보관

지난 달의 K2 숫자는 그 달에 연구가 학습한 모형으로 낸다. 모형이 없는 달은 K2 줄이 `no-model`로 남고 B0와 실제 값 숫자만 나온다.
보관한 뒤에는 그 달이 `no-model`이던 업체를 다음 회차들이 하나씩 다시 매긴다(ADR 0123 결정 3).

연구 모형(`attn-K2-<달>.pt`)은 이미지에 npz로 실려 있다(`apps/dataplane/src/eatbid/value_check/archive/`, 2025-09~2026-11 열다섯 벌).
2026-12 모형은 지금 달 값이 쓰는 `learned_pick/frozen/k2-2026-12.npz`이고, 이미 활성 모형으로 올라가 있으면 재생이 그대로 읽는다.

### 2.1 다시 옮길 때(연구 PC)

연구가 모형을 바꾸었을 때만 한다. 연구 폴더는 읽기만 하고 GPU를 쓰지 않는다.

```powershell
$env:CUDA_VISIBLE_DEVICES=""; uv run --project apps/dataplane --with torch==2.11.0 --index https://download.pytorch.org/whl/cpu python tools/learned-pick/convert_monthly.py --source <research-2026-12>/stage2-learn <research-2026-12>/stage2-learn/results/train_K2.log --source <research-2026-12>/stage4-confirm/frozen <research-2026-12>/stage4-confirm/sealed/train_K2.log --out-dir apps/dataplane/src/eatbid/value_check/archive --torch-version 2.11.0+cu128 --device cuda
```

도구는 모형 파일 안의 λ·검증 달·검증 비율·걸음을 학습 기록 한 줄과 대조하고, 하나라도 다르면 쓰지 않고 멈춘다. 메타의 출처 열
(`source_pt_sha256`, `code_hash` = 그 폴더 `methods.py`·`train_attn.py` 지문)이 `mart.learned_pick_model`의
`research_freeze_sha256`·`research_code_hash`로 간다. 옮긴 뒤 `pytest apps/dataplane/tests/value_check`가 열다섯 벌을 다시 읽어
검사한다.

### 2.2 운영 DB에 보관(사람이 정한 뒤)

운영 DB 쓰기다. 사용자가 정한 뒤에만 낸다.

```powershell
argo submit --from workflowtemplate/eatbid-dataplane -n eatbid --entrypoint value-check-model-archive
```

모형마다 `mart.learned_pick_model` build 하나를 `verified`로 남기고 활성화하지 않는다. 값 계산은 활성 모형만 읽으므로 지금 고객
값은 바뀌지 않는다. 같은 sha256의 모형이 이미 있으면 그 build를 쓰고 새로 쓰지 않으므로 두 번 내도 된다. 결과 문서의
`months[].reused`가 이번에 새로 쓴 달인지 알려 준다.

## 3. 대기 줄이 30분 넘게 남을 때

감시 기대 `value-check-target-waiting`이 울린다. 확인 대상과 값을 받는 등록 업체를 모두 본다. 활성 성적이 있어도 그 뒤의 다시 계산이 실패한 채
30분이 지났거나 달이 넘어간 지 하루가 지나도 새 달 성적이 없으면 울린다(`scored_to_month`가 지금 활성 성적의 끝 달이다). 위반 행의
`last_run_status`와 `last_failure_category`로 가른다.

활성 성적이 없는 업체는 대상이 된 지 30분이 지난 뒤 다음 가운데 하나일 때만 울린다. 사업장 여럿을 한꺼번에 등록해 차례를 기다리는 동안에는 울리지
않는다(#1323).

- 넣은 뒤의 계산이 실패했다. 일시 오류(`TRANSIENT_NETWORK`)는 마지막 실행에서 30분이 더 지나야 한다.
- 30분 안에 시작해 성공이나 실패로 끝난 계산이 하나도 없다. 예약이나 자물쇠가 멈췄거나, 맨 앞 업체의 회차가 메모리 부족 등으로 죽기를 되풀이하는
  것이다.
- 줄은 움직이는데 30분에 대상 업체 하나마다 10분을 더한 시간도 넘겼다. 대상이 열 곳이면 130분이다. 이 업체만 집히지 않는 것이다.

| `last_run_status` | 뜻 | 할 일 |
|---|---|---|
| `never-picked` | 회차가 그 줄을 아직 집지 못했다 | `eatbid-value-check-replay` 최근 회차가 도는지 본다. 모두 `Pending`이면 `eatbid-mart-build` mutex를 오래 쥔 단계가 있다 — [수집 runbook](collection-runbook.md)의 자물쇠 절과 `eatbid-lock-release` 결과를 본다. 최근 회차가 다른 업체를 계속 계산하고 있으면 이 업체만 집히지 않는 까닭을 대기 순서(`value_check/pending.py`)에서 찾는다. 최근 회차가 실패로 끝났으면 맨 앞 업체에서 죽기를 되풀이하는 것이므로 마지막 상태가 `building`인 업체를 아래 행대로 본다 |
| `building`·`verified` | 집었는데 끝나지 않았다 | 그 회차 로그를 본다. 회차가 죽었으면 다음 회차가 같은 줄을 다시 집는다(죽은 `building`은 대기로 본다) |
| `failed`, `TRANSIENT_NETWORK` | DB 연결 끊김 같은 일시 오류가 처음 실행까지 세 번 이어져 멈췄다 | PostgreSQL이 그 시각에 재시작했거나 연결이 끊겼는지 본다. DB가 정상이면 확인 대상을 빼고 다시 넣는다 |
| `failed`, `CONFIGURATION` | 계산 오류나 계약 위반이다 | 회차 로그에서 원인을 찾는다. 같은 달에는 다시 집지 않는다 |
| `active`·`superseded` | 앞 계산은 성공했는데 새 달 성적이 하루 넘게 없다 | `never-picked`와 같은 순서로 예약과 자물쇠를 본다 |

원인을 고친 뒤 같은 달에 다시 계산하려면 그 업체를 확인 대상으로 넣는다(이미 있으면 빼고 다시 넣는다). 값을 받는 등록 업체도 같다 — 넣은 시각이
실패보다 뒤면 다음 회차가 집는다. 그러지 않으면 다음 달에 다시 집는다.

일시 오류로 볼 것은 `failures/categories.py`의 `is_transient_database_error`가 정한다. 이 분류는 `mart.build.failure_category`에만 남고 pod
종료 코드는 원인과 관계없이 교착·잠금 충돌이 아니면 64다. DB가 완전히 내려가 실패 기록도 못 쓴 회차는 build가 `building`으로 남고 다음 회차가
이어받는다. 이 경우와 메모리 부족으로 강제 종료된 회차는 횟수에 들지 않는다.

`value-check-drop-stuck`이 울리면 대상에서 뺀 업체를 성적에서 빼는 회차가 실패해 멈춘 것이다(회차 결과의 `reason`이 `drop-failed`). 회차 로그에서
원인을 고친다. 어떤 업체든 새로 계산한 회차가 성공하면 함께 빠진다.

```sql
-- 업체마다 마지막 계산 build와 끝 달·걸린 초
select s.supplier_party_id, s.to_month_kst, b.build_id, b.status, b.failure_category,
       s.read_seconds, s.compute_seconds, b.started_at, b.activated_at
  from mart.value_model_score_target s
  join mart.build b on b.build_id = s.build_id
 where s.computed_in_build_id = s.build_id
 order by s.build_id desc
 limit 20;
```

## 4. 숫자 읽는 법

- 줄 하나는 (업체, 개찰 달, 모델)이다. `auction_count`는 그 달 업체가 실제로 낸 하한 90% 공고 수다.
- `expected_wins`·`expected_amount`는 예정가격 분포 위의 기대값이고, `replay_wins`·`replay_amount`는 실제로 뽑힌 예정가격 하나로
  다시 굴린 결과다. `actual_*`은 같은 공고에서 업체가 실제로 낸 값의 같은 숫자다.
- `wins_difference_low/high`·`amount_difference_low/high`는 (모델 − 실제) 기대 차이의 95% 운 구간이다. 구간이 0을 품으면 그 달
  차이는 운과 구별되지 않는다.
- `below-memory-minimum`은 직전 석 달 그 업체 공고가 70건보다 적어 모델 값을 못 낸 달이다. 서버 B0의
  `market-rounds-below-minimum`과 같은 조건이다.
