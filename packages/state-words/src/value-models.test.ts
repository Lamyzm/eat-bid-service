import { describe, expect, test } from "bun:test";

import { VALUE_MODEL_SELECTION_REASONS, valueModelsBasisText, valueModelsSummaryText, valueModelWinsText, valueModelWords } from "./value-models";

describe("값 모델 화면 글", () => {
  test("아는 모델은 이름과 설명을, 모르는 모델 id는 대문자 이름과 빈 설명을 낸다", () => {
    expect(valueModelWords("v6")).toEqual({ name: "V6", description: "이 사업장 지난 공고를 바탕으로, 공고마다 기초금액과 참여 업체 수에 맞춰 고른 값" });
    expect(valueModelWords("x9")).toEqual({ name: "X9", description: "" });
  });

  test("성적 한 줄은 확정 문구이고 성적이 없으면 숫자를 짓지 않는다", () => {
    expect(valueModelWinsText(41)).toBe("이 값을 넣었다면 낙찰 41건");
    expect(valueModelWinsText(null)).toBe("이 기간엔 계산할 기록이 없어요");
    expect(valueModelsBasisText(178)).toBe("아래 낙찰 건수는 넣은 공고 178건에서 이 사업장 값만 모델 값으로 바꿔 다시 계산했어요(다른 업체 값과 예정가격은 그대로)");
  });

  test("선정 이유는 확정 세 문장이고 목록 머리는 같은 해면 끝 달을 줄인다", () => {
    expect(Object.values(VALUE_MODEL_SELECTION_REASONS)).toEqual([
      "최근 6개월 성적 1등", "1·2등 차이가 작아 지난달 선정 유지", "기록이 적어 전국 1등",
    ]);
    expect(valueModelsSummaryText(3, "2026-06", "2026-11")).toBe("모델 3개 · 최근 6개월(2026-06~11)");
    expect(valueModelsSummaryText(3, "2025-12", "2026-05")).toBe("모델 3개 · 최근 6개월(2025-12~2026-05)");
  });
});
