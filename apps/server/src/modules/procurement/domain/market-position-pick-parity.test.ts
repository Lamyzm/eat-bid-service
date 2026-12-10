import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";
import { canonicalDecimal } from "@eatbid/domain";

import { floorRelativeRatio, pickMarketMultiples } from "./market-position-pick";
import { MARKET_POSITION_PICK } from "./market-position-pick-table";
import { PLANNED_RATIO_DISTRIBUTION } from "./planned-ratio-distribution-table";

// dataplane 확인 대상 재생의 B0(`value_check/replay.py`)가 같은 파일로 같은 정답을 내는지 본다. 둘 중 하나의 계산식이 바뀌면 둘 중 한 시험이 깨진다.
const parity = JSON.parse(
  readFileSync(join(import.meta.dir, "../../../../../../tools/value-check/b0-parity.json"), "utf8"),
) as {
  readonly rounds: readonly { readonly competitors: readonly string[] }[];
  readonly expected: { readonly multiple: string };
};

describe("확인 대상 재생 B0 대조", () => {
  test("업체를 뺀 합성 시장 80건에서 dataplane 재생 B0와 같은 한 장 배수를 고른다", () => {
    const result = pickMarketMultiples({
      rounds: parity.rounds.map((round) => ({
        competitorRatios: round.competitors.map((ratio) => floorRelativeRatio(canonicalDecimal(ratio, 8))),
      })),
      tickets: 1,
      candidates: MARKET_POSITION_PICK.candidates,
      distribution: PLANNED_RATIO_DISTRIBUTION,
    });
    expect(result.multiples).toEqual([parity.expected.multiple]);
  });
});
