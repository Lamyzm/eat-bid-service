# 0135 — 끊긴 정시 회차는 같은 모드의 더 늦은 회차가 봉인되면 스스로 닫힌다

- Status: Accepted
- Date: 2026-12-24
- Supersedes: "결론 없이 끝난 release는 자동으로 닫지 않는다"는 운영 규칙(EAT-122, [수집 runbook](../operations/collection-runbook.md) §3)의 정시 회차 몫과,
  [ADR 0064](0064-results-only-collection-lane.md) Consequences의 "`planned-release-age` 경보가 울리면 runbook대로 `fail-release`한다". 백필과 봉인된 뒤 멎은 run의 규칙은
  그대로다.
- 관련 작업: [#1300](https://github.com/Lamyzm/eat-bid-service/issues/1300), [#637](https://github.com/Lamyzm/eat-bid-service/issues/637)
- 승인: 24시간 수집([ADR 0133](0133-collect-all-day-every-day.md))의 검토에서, 운영에 켜기 전에 넣기로 했다.

## Context

**수집 회차가 상세를 받다가 끊기면 `planned` release와 `running` run이 남고, 사람이 `fail-release`로 닫아야 했다.** 파드가 메모리 부족이나 노드 재시작으로 사라지면
끝맺음을 적을 프로세스가 없다. eaT가 막아 실패한 회차도 run만 `failed`가 되고 release는 `planned`로 남는다.

자동으로 닫지 않은 까닭은 `planned`가 "아직 이어서 할 수 있음"을 뜻했기 때문이다. 이 규칙은 백필이 끊겼을 때 정했다(2026-09-10, EAT-122). 백필은 같은 날짜 창을 다시
부르는 다음 회차가 없으므로 이어 가는 것이 이득이다. 정시 회차는 다르다.

1. **더 늦은 회차가 봉인되면 앞 회차를 이어 갈 이유가 없다.** 상세를 다시 부를 공고는 봉인된 마지막 release와 견줘 고른다([ADR 0037](0037-poll-open-detail-refetch-policy.md) 결정 2).
   끊긴 회차는 봉인되지 않았으므로 기준이 되지 못한다. 다음 회차는 끊긴 회차보다 오래된 기준과 견주므로, 끊긴 회차가 받으려던 새 공고와 신호 변경을 다시 고른다.
   정해 둔 창의 끝에 걸린 공고만 예외이고, 그 세 경우는 Consequences에 적는다.
2. **닫지 않으면 경보가 쌓인다.** `backfill-progress`는 90분 넘게 멎은 run마다 열리고, `planned-release-age`는 하루 넘은 release가 셋이 되면 열린다. 하루 회차가
   114개에서 432개로 늘면(ADR 0133) 끊기는 회차도 는다. 사람이 할 판단이 없는 닫기를 매번 부탁하게 된다.

## Decision

1. **`validate`가 release를 봉인하고 발행 판정을 적은 뒤, 앞선 끊긴 회차를 닫는다.** 닫을 회차는 다음을 모두 만족한다.
   - 봉인한 회차와 소스와 모드가 같고, 회차가 만들어진 시각(`as_of`)이 더 이르다. 모드는 `poll-open`, `daily-reconcile`, `poll-results` 셋이다.
   - release가 `planned`다.
   - 최근 30분 안에 시작한 run, 받은 관측, 정규화 기록이 하나도 없다. 같은 모드의 예약은 겹쳐 돌지 않으므로(`Forbid`), 이 조건은 사람이 따로 낸 회차와 `argo retry`로
     이어 가는 회차를 지킨다.
   - 다른 거래가 그 release를 잠그고 있지 않다. 잠겨 있으면 기다리지 않고 다음 봉인에 맡긴다.
2. **닫는 거래는 `fail-release`와 같다.** release를 `failed`로 바꾸고 열린 run을 같은 범주로 끝낸다. run이 이미 실패로 끝났으면 그 범주(예: `SOURCE_THROTTLED`)를
   release에 옮긴다. run이 열린 채 남은 회차는 `INTERRUPTED`다. 받은 원본과 관측은 지우지 않는다. 파드가 사라진 회차뿐 아니라 `capture`가 원천 무응답(69)이나
   설정 오류(64)로 끝난 회차도 run이 열린 채 남으므로 `INTERRUPTED`에 섞인다. 둘을 나누려면 그 회차의 pod exit code를 본다.
3. **닫기가 실패해도 이 회차의 발행은 그대로 간다.** 실패는 실행 로그에 `superseded-release-close-failed`로 남고, 닫은 회차는 `superseded-release-closed`로 하나씩 남는다.
   계속 닫지 못하면 `planned-release-age`가 사람을 부른다. 예외가 하나 있다. 닫는 도중 DB 연결 자체가 끊기면 `validate`가 오류(64)로 끝난다. 저장하지 못한 작업을 남긴
   명령을 성공으로 보고하지 않는 장치(EAT-264)가 끊긴 연결도 그렇게 판정하기 때문이다. 봉인과 발행 판정은 이미 적혔으므로 `argo retry`로 `validate`부터 이어 간다.
4. **나머지는 사람이 닫는다.** 백필과 재처리는 이어 갈 이유가 남아 있다. release가 봉인된 뒤 멎은 run은 앞 단계까지의 결과가 온전하므로 무엇이 참인지 확인한 뒤
   `close-stalled-run`으로 닫는다. 감시 수집(`watch`)은 스스로 닫는 길이 따로 있다([ADR 0115](0115-auction-event-drives-collection-and-values.md) 결정 3).

## Consequences

- 끊긴 `poll-open`과 `poll-results` 회차는 30분이 지난 뒤 처음 봉인되는 같은 모드의 회차가 닫는다. 회차가 10분 안에 끝나는 평시에는 끊긴 지 한 시간 안에 닫혀
  `backfill-progress`의 90분보다 이르다. 수집 자체가 멈춰 있으면 닫을 회차도 없으므로 경보는 전처럼 열린다.
- 끊긴 `daily-reconcile`은 다음 날 재대조가 봉인될 때 닫힌다. 그 사이 `backfill-progress`는 한 번 열린다.
- **다음 회차가 다시 고르지 않는 공고가 세 경우 있다.** 모두 끊긴 회차를 이어 가지 않으면 전에도 빠지던 것이고 이 규칙이 새로 만든 공백은 아니다.
  - 마감 뒤 2시간 창의 마지막 칸(마감 뒤 90~120분). `poll-open`은 신호가 그대로여도 마감 뒤 2시간 동안 30분마다 상세를 한 번 더 부른다. 10:00에 마감한 공고라면
    11:30~11:50 회차가 하나도 봉인되지 못하고 다음 회차가 12:10에 시작했을 때 마지막 한 번을 부르지 않는다. 하나만 끊기면 그 칸의 다음 회차가 부른다. 상태나 투찰 수가
    바뀐 공고는 창과 상관없이 신호로 다시 고른다.
  - 자정을 넘긴 공고. `poll-open`과 `poll-results`의 창은 오늘 하루다. 자정 직전에 끊긴 회차가 부르려던, 그날 마감된 공고는 다음 날 창에 없다. 재대조가 받는다.
  - 재대조 창의 맨 앞 하루. `daily-reconcile`의 창은 오늘을 포함한 7일이라 다음 날 창에는 끊긴 날의 첫날이 없다. 그 하루에 마감한 공고가 5일째에 바뀐 경우만 빠진다.
    [2026-09-03 실측](../evidence/source-boundary/2026-09-03-collection-mode-windows.md)에서 5일째에 바뀐 공고는 1,000건 중 3건이었고 그 뒤로는 없었다.
- **닫힌 회차는 `argo retry`로 이어 갈 수 없다.** 단계들이 `planned`가 아닌 release를 거부하므로 오류로 끝난다. 더 늦은 회차가 봉인됐으므로 이어 갈 필요가 없다.
- 살아 있는 회차가 닫힐 수도 있다. 사람이 낸 회차나 `argo retry`한 회차가 소스 semaphore를 30분 넘게 기다리거나, 정규화 묶음 하나가 30분을 넘기면 그 사이 남는 기록이
  없다. 정규화 기록의 시각은 파드가 시작한 시각 하나다. 닫힌 실행은 다음 단계에서 오류(64)로 끝나고, 받으려던 변화는 뒤 회차가 이미 다시 골랐다.
- 배포한 뒤 처음 봉인되는 회차는 그때까지 `planned`로 남아 있던 같은 모드의 회차를 한꺼번에 닫는다.
- 끊긴 회차의 수는 `ingest.source_release`의 `failed`와 `failure_category`로 센다. 스스로 닫히므로 경보만 보아서는 끊김이 잦아진 것을 알 수 없다. 회차의 실패 자체는
  `cron-workflow` 기대가 전처럼 알린다.
- `INTERRUPTED`로 닫은 run의 `ended_at`은 멎은 시각이 아니라 닫은 시각이다. 상태 보고의 회차 소요는 이 run을 빼고 센다. 관리자 수집 화면의 걸린
  시간에는 닫은 때까지의 시간이 나온다([#1324](https://github.com/Lamyzm/eat-bid-service/issues/1324)). 닫힌 회차는 보고에서 "끝맺지 못함"이 아니라 "실패"로 센다.

## Rejected alternatives

- **Workflow의 `onExit`가 닫는다.** 노드 재시작과 `argo terminate`에서는 exit handler가 돌지 않는다. 다음 회차가 봉인되기 전에 닫으면 이어 갈 수 있는 회차까지 닫는다.
- **따로 도는 청소 예약을 둔다.** 닫을 까닭은 다음 회차의 봉인에서 생기므로 그 자리에서 닫으면 예약과 이미지 실행이 하나씩 줄어든다.
- **닫기를 봉인과 한 거래에 넣는다.** 뒷정리가 실패하면 받은 공고까지 내보내지 못한다.
- **다른 모드의 봉인으로도 닫는다.** `poll-results`는 상태가 바뀐 공고만 부르므로 `poll-open`이 받으려던 새 공고, 마감 변경, 정정, 마감 뒤의 투찰 수 변화를 받지
  않는다. 재대조와 정시 수집은 창이 다르다.
- **시간만 보고 닫는다.** 더 늦은 회차가 없으면 끊긴 회차가 받던 변화를 아무도 다시 받지 않았다. 그때는 이어 가는 것이 맞다.
