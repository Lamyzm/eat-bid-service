import { describe, expect, test } from "bun:test";

import { readFileSync } from "node:fs";
import path from "node:path";

import { valueModelSelectionReasonText, valueModelsBasisText, valueModelsPanelBasisText, valueModelsSummaryText, valueModelWinsText, valueModelWords } from "./value-models";

describe("값 모델 화면 글", () => {
  test("아는 모델은 이름과 설명을, 모르는 모델 id는 대문자 이름과 빈 설명을 낸다", () => {
    expect(valueModelWords("v6")).toEqual({ name: "V6", description: "이 사업장 지난 공고를 바탕으로, 공고마다 기초금액과 참여 업체 수에 맞춰 고른 값" });
    expect(valueModelWords("x9")).toEqual({ name: "X9", description: "" });
  });

  test("성적 한 줄은 확정 문구이고 성적이 없으면 숫자를 짓지 않는다", () => {
    expect(valueModelWinsText(41)).toBe("이 값을 넣었다면 낙찰 41건");
    expect(valueModelWinsText(null)).toBe("이 기간엔 계산할 기록이 없어요");
    expect(valueModelsBasisText(178)).toBe("아래 낙찰 건수는 넣은 공고 178건에서 이 사업장 값만 모델 값으로 바꿔 다시 계산했어요(다른 업체 값과 예정가격은 그대로)");
    expect(valueModelsPanelBasisText(44)).toBe("낙찰 건수는 넣은 공고 44건에서 이 사업장 값만 모델 값으로 바꿔 다시 계산했어요");
  });

  test("선정 이유: 1등·기록 적음은 확정 문장이고 유지는 1등과의 차이와 바꾸는 기준을 업체마다 넣는다", () => {
    const reason = (input: { reason?: "leader" | "kept" | "few-records"; ruleVersion?: string; leaderWins?: number | null; selectedWins?: number | null }) =>
      valueModelSelectionReasonText({
        selection: { modelId: "k2", reason: input.reason ?? "kept", ruleVersion: input.ruleVersion ?? "sel-2026-12-16" },
        models: [
          { modelId: "k2", windowWins: input.selectedWins ?? null },
          { modelId: "v6", windowWins: input.leaderWins ?? null },
          { modelId: "b0", windowWins: 0 },
        ],
      });
    expect(reason({ reason: "leader" })).toBe("최근 6개월 성적 1등");
    expect(reason({ reason: "few-records" })).toBe("이 사업장 기록이 적어 전국 1등 방식을 써요");
    // 해들푸드 12월: V6 16건 · K2 12건. 1.5 × √16 = 6이라 7건 차이부터 바꾼다.
    expect(reason({ leaderWins: 16, selectedWins: 12 })).toBe("지난달과 같아요. 1등 V6이 낙찰 4건 앞서지만, 7건 이상 앞서야 바꿔요");
    // 1.5 × √18 = 6.36 → 6건 차이는 아직 유지이고 기준은 7건이다(반올림 6건이면 문장과 규칙이 어긋난다).
    expect(reason({ leaderWins: 18, selectedWins: 12 })).toBe("지난달과 같아요. 1등 V6이 낙찰 6건 앞서지만, 7건 이상 앞서야 바꿔요");
    // 모르는 판이나 숫자가 없으면 숫자를 짓지 않는다.
    expect(reason({ ruleVersion: "sel-2099-01-01", leaderWins: 16, selectedWins: 12 })).toBe("지난달과 같아요. 1등과 차이가 작아 바꾸지 않았어요");
    expect(reason({})).toBe("지난달과 같아요. 1등과 차이가 작아 바꾸지 않았어요");
    // 사전에 없는 모델이 1등이면 이름의 조사를 짐작하지 않고 이름을 뺀다.
    expect(valueModelSelectionReasonText({
      selection: { modelId: "k2", reason: "kept", ruleVersion: "sel-2026-12-16" },
      models: [{ modelId: "k2", windowWins: 12 }, { modelId: "x9", windowWins: 16 }],
    })).toBe("지난달과 같아요. 1등이 낙찰 4건 앞서지만, 7건 이상 앞서야 바꿔요");
  });

  test("바꾸는 기준의 배수는 서버 선정 규칙의 판·배수와 같다(ADR 0124)", () => {
    const source = readFileSync(
      path.join(import.meta.dir, "../../../apps/server/src/modules/procurement/domain/value-model-selection.ts"),
      "utf8",
    );
    const version = /version: "([^"]+)"/.exec(source)?.[1];
    const margin = Number(/switchMargin: ([0-9.]+)/.exec(source)?.[1]);
    expect(version).toBe("sel-2026-12-16");
    expect(margin).toBe(1.5);
    // 판이 같으면 같은 배수로 문장을 짓는다: 1등 16건이면 기준 = 내림(배수 × 4) + 1.
    expect(
      valueModelSelectionReasonText({
        selection: { modelId: "k2", reason: "kept", ruleVersion: version ?? "" },
        models: [{ modelId: "k2", windowWins: 16 }],
      }),
    ).toContain(
      `${Math.floor(margin * 4) + 1}건 이상 앞서야`,
    );
  });

  test("목록 머리는 같은 해면 끝 달을 줄인다", () => {
    expect(valueModelsSummaryText(3, "2026-06", "2026-11")).toBe("모델 3개 · 최근 6개월(2026-06~11)");
    expect(valueModelsSummaryText(3, "2025-12", "2026-05")).toBe("모델 3개 · 최근 6개월(2025-12~2026-05)");
  });
});
