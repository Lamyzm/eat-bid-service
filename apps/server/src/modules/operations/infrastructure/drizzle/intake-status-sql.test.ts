import { describe, expect, test } from "bun:test";

import { INTAKE_LANE_MODES } from "./intake-status-sql";

describe("수집 표지 갈래 대응표(#949 전 임시)", () => {
  test("새 공고는 poll-open, 개찰 결과는 poll-results와 poll-open으로만 이루어진다", () => {
    const lanes = (lane: string) => INTAKE_LANE_MODES.filter((entry) => entry.lane === lane).map((entry) => entry.mode).toSorted();
    expect(lanes("notices")).toEqual(["poll-open"]);
    expect(lanes("results")).toEqual(["poll-open", "poll-results"]);
  });

  test("재대조·감시·재처리·백필 모드는 어느 갈래에도 들지 않는다", () => {
    const modes = INTAKE_LANE_MODES.map((entry) => entry.mode);
    for (const excluded of ["daily-reconcile", "watch", "replay", "backfill"]) expect(modes).not.toContain(excluded);
  });
});
