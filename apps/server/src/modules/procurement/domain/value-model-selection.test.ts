import { describe, expect, test } from "bun:test";

import { selectValueModel, type MonthModelWins, type SelectableValueModel } from "./value-model-selection";

/** 2026-01부터 달마다 모델별 재생 낙찰을 준다. `null`은 그 달 그 모델 값이 없었다는 뜻이다. */
function months(perMonth: readonly Partial<Record<SelectableValueModel, number | null>>[]): MonthModelWins[] {
  return perMonth.flatMap((wins, offset) =>
    (["k2", "v6", "b0"] as const).map((modelId) => ({
      month: `2026-${String(offset + 1).padStart(2, "0")}`,
      modelId,
      replayWins: wins[modelId] === undefined ? 0 : wins[modelId]!,
      auctionCount: 100,
    })));
}

const even = { k2: 3, v6: 3, b0: 3 };

describe("이번 달 선정 규칙", () => {
  test("창 6달에 세 모델 성적이 다 있지 않으면 기록이 적어 전국 1등(K2)이다", () => {
    const rows = months([even, even, { ...even, k2: null }, even, even, even]);
    const selection = selectValueModel(rows, "2026-07");

    expect(selection).toMatchObject({ modelId: "k2", reason: "few-records", windowFrom: "2026-01", windowTo: "2026-06" });
    expect(selection.windowWins.k2).toBeNull();
    expect(selection.windowWins.v6).toBe(18);
    expect(selection.windowAuctionCount).toBe(600);
  });

  test("성적이 없거나 창보다 짧으면 기록이 적다", () => {
    expect(selectValueModel([], "2026-12").reason).toBe("few-records");
    expect(selectValueModel(months([even, even, even]), "2026-04").reason).toBe("few-records");
  });

  test("1등이 지난달 선정보다 1.5·√(1등 낙찰)건 넘게 앞서면 바꾸고, 그 안이면 지난달 선정을 유지한다", () => {
    // 창 합: V6 6×5=30, K2 6×3=18. 차이 12 > 1.5×√30≈8.2 → V6.
    const clear = selectValueModel(months(Array(6).fill({ k2: 3, v6: 5, b0: 3 })), "2026-07");
    expect(clear).toMatchObject({ modelId: "v6", reason: "leader" });
    // 창 합: V6 24, K2 18. 차이 6 ≤ 1.5×√24≈7.3 → K2 유지.
    const close = selectValueModel(months(Array(6).fill({ k2: 3, v6: 4, b0: 3 })), "2026-07");
    expect(close).toMatchObject({ modelId: "k2", reason: "kept" });
    expect(close.windowWins).toEqual({ k2: 18, v6: 24, b0: 18 });
  });

  test("선두가 16건이면 격차가 정확히 6건일 때는 유지하고 7건부터 바꾼다", () => {
    const july = (k2: number) => selectValueModel(months([{}, {}, {}, {}, {}, { k2, v6: 16 }]), "2026-07");

    expect(july(10)).toMatchObject({ modelId: "k2", reason: "kept" });
    expect(july(9)).toMatchObject({ modelId: "v6", reason: "leader" });
  });

  test("지난달 선정이 다음 달의 기준이 되어, 한 번 바꾼 모델은 작은 차이로 되돌아가지 않는다", () => {
    // 1~6월 V6가 크게 앞서 7월 V6. 8월 창(2~7월)은 K2 30 대 V6 28로 K2가 앞서지만 차이가 운 구간 안이라 V6를 유지한다.
    const rows = months([...Array(6).fill({ k2: 3, v6: 5, b0: 3 }), { k2: 15, v6: 3, b0: 3 }]);
    expect(selectValueModel(rows, "2026-07").modelId).toBe("v6");
    expect(selectValueModel(rows, "2026-08")).toMatchObject({ modelId: "v6", reason: "kept", windowFrom: "2026-02", windowTo: "2026-07" });
  });

  test("동점이면 지난달 선정을 그대로 둔다", () => {
    expect(selectValueModel(months(Array(6).fill(even)), "2026-07")).toMatchObject({ modelId: "k2", reason: "leader" });
  });
});
