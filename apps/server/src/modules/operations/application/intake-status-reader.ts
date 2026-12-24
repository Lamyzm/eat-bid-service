/**
 * @module 책임: 수집 표지가 읽는 갈래별 수집 사실(마지막 발행 끝·도는 회차 시작·수집 기준이 있는 모드)과 활성 build record, 그것을 읽는 port를 정의한다(ADR 0121 결정 4·5).
 *
 * reader는 사실을 옮길 뿐 판정하지 않는다. `fresh`·`collecting`·`late`는 문턱이 한 곳에 있어야 #907 결과에 맞춰 한 줄만 고치므로
 * application(`intake-status-judge.ts`)이 정한다. 갈래(새 공고·개찰 결과)가 어느 수집 모드로 이루어지는지는 adapter가 소유한다 —
 * replay·backfill·재대조는 갈래에 들지 않으므로 여기 record에 나타나지 않는다.
 */
import type { Temporal } from "@eatbid/domain";

export type IntakeLane = "notices" | "results";

export interface IntakeLaneRecord {
  readonly lane: IntakeLane;
  /** 이 갈래를 이루는 모드 중 수집 기준 행이 있는 것. 비면 판정할 근거가 없어 `unknown`이다. */
  readonly modes: readonly string[];
  /** 갈래의 모드에서 마지막으로 발행된 run이 끝난 시각. 회차의 끝은 그 안 run 끝의 가장 늦은 값이라 run으로 읽어도 같다. */
  readonly lastPublishedAt: Temporal.Instant | null;
  /**
   * 도는 회차(workflow 하나 = 회차 하나) 중 가장 먼저 시작한 것의 시작 시각. 같은 모드에서 그보다 늦게 시작한 회차가 끝났으면
   * 죽은 잔여로 보고 넣지 않는다 — 넣으면 Argo가 끊은 옛 회차 하나로 갈래가 영영 `수집 늦음`이 된다.
   */
  readonly runningSince: Temporal.Instant | null;
}

export interface IntakeVisibleBuildsRecord {
  readonly openAuctionBuildId: bigint | null;
  readonly roundSummaryBuildId: bigint | null;
  /** 활성 build가 담은 마지막 새 공고 회차(정리 회차 포함)가 끝난 시각이다 — build 계산 시작 앞에 발행을 끝낸 가장 늦은 회차. 없으면 null이다. */
  readonly noticesThrough: Temporal.Instant | null;
  /**
   * 정기 결과 수집(정리 회차 포함) 가운데 마지막 발행이 끝난 시각이다. 회차 요약은 build 뒤의 수집도 바로 읽으므로(ADR 0140) 이때까지 발행을 끝낸
   * 결과는 build에 있든 없든 화면 숫자에 들어 있다. 새 결과가 없던 회차에서도 앞으로 간다. 활성 build가 없으면 null이다.
   */
  readonly resultsThrough: Temporal.Instant | null;
}

export interface IntakeStatusRecord {
  readonly notices: IntakeLaneRecord;
  readonly results: IntakeLaneRecord;
  readonly visible: IntakeVisibleBuildsRecord;
}

export interface IntakeStatusReader {
  /**
   * `asOf` 뒤에 시작하거나 끝난 run은 보지 않는다. 같은 시각으로 두 번 읽으면 같은 답이어야 판정이 재현된다. `visible`은 예외다 — 화면 조회가 지금
   * 읽는 build와 발행을 그대로 옮기므로 `asOf`로 자르지 않는다. 자르면 표지가 화면 숫자보다 앞선 시각을 말할 수 있다.
   */
  read(asOf: Temporal.Instant): Promise<IntakeStatusRecord>;
}
