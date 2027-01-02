import { describe, expect, test } from "bun:test";
import { intakeFeedV1ResponseSchema, intakeRegionsV1ResponseSchema } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { kstDate, kstDateOf } from "../../../../procurement/domain/kst-day";
import type { NationalBasis } from "../../application/national-day";
import { regionCountTable } from "../../application/read-region-counts";
import { NOW, TODAY_START, TOMORROW_START, counts, noticeFacts, resultFacts, sido, sigungu } from "../../testing/national-board-records";
import { toIntakeFeedResponse, toIntakeRegionsResponse } from "./national-board.presenter";

const BASIS: NationalBasis = {
  day: kstDateOf(NOW),
  window: { from: TODAY_START, until: TOMORROW_START, asOf: NOW },
  builds: { notices: null, results: null },
  roundSummary: null,
};

describe("전국 현황판 공개 응답", () => {
  test("지역 건수는 활성 여부 같은 안쪽 칸 없이 계약 schema를 통과하고, 활성 build가 없는 갈래는 계보가 null이다", () => {
    const table = regionCountTable([sido(2, "경남", "south-gyeongsang", [sigungu(2001, "김해시")])], [{ sidoId: 2n, sigunguId: 2001n, counts: counts(1, 2, 3, 2) }]);
    const wire = intakeRegionsV1ResponseSchema.parse(toIntakeRegionsResponse({ ...table, ...BASIS, nextOpening: null }));

    expect(wire.sidos[0]).toEqual({
      sido: { codeValueId: "2", code: "2", scheme: "eat:auction-location-sido", label: "경남" },
      shapeKeys: ["south-gyeongsang"],
      counts: counts(1, 2, 3, 2),
      sigungus: [{ sigungu: { codeValueId: "2001", code: "2001", scheme: "eat:auction-location-sigungu", label: "김해시" }, counts: counts(1, 2, 3, 2) }],
      unknownSigungu: counts(),
    });
    expect(wire.meta).toMatchObject({ day: "2026-12-24", calculationVersion: "intake-national-2" });
    expect(wire.meta.lineage.notices.buildId).toBeNull();
  });

  test("담은 결과 수집의 범위는 물은 요청에만 싣고, 활성 build가 없으면 null이다", () => {
    const table = { ...regionCountTable([], []), ...BASIS, nextOpening: null };
    const roundSummary = { buildId: 43n, publicationsAfterBuild: 3, resultsThrough: Temporal.Instant.from("2026-12-24T05:12:03.4Z") };

    expect(toIntakeRegionsResponse({ ...table, roundSummary }).meta).not.toHaveProperty("collected");
    expect(intakeRegionsV1ResponseSchema.parse(toIntakeRegionsResponse({ ...table, roundSummary }, { collected: true })).meta.collected)
      .toEqual({ resultsThrough: "2026-12-24T05:12:03.4Z", publicationsAfterBuild: 3 });
    expect(toIntakeRegionsResponse(table, { collected: true }).meta.collected).toBeNull();
  });

  test("합친 통합 전 시도는 물은 요청에만 싣는다", () => {
    const table = { ...regionCountTable([sido(2, "경남", "south-gyeongsang", [])], []), ...BASIS, nextOpening: null };

    expect(toIntakeRegionsResponse(table).sidos[0]).not.toHaveProperty("foldedSidos");
    expect(intakeRegionsV1ResponseSchema.parse(toIntakeRegionsResponse(table, { foldedSidos: true })).sidos[0]?.foldedSidos).toEqual([]);
  });

  test("묶음의 시각은 마이크로초까지 그대로 실어, 화면이 그 시각으로 묶음을 다시 물을 수 있다", () => {
    const arrivedAt = Temporal.Instant.from("2026-12-24T05:10:12.345678Z");
    const wire = intakeFeedV1ResponseSchema.parse(toIntakeFeedResponse({
      ...BASIS,
      listedDay: kstDate("2026-12-24"),
      total: 2,
      groups: [
        { kind: "notices", arrivedAt, count: 1, rows: [noticeFacts(3)] },
        { kind: "results", arrivedAt, count: 1, rows: [resultFacts(2)] },
      ],
      before: arrivedAt,
    }));

    expect(wire.groups.map((group) => [group.kind, group.arrivedAt, group.rows[0]?.title])).toEqual([
      ["notices", "2026-12-24T05:10:12.345678Z", "급식 식재료 구매 3"],
      ["results", "2026-12-24T05:10:12.345678Z", "급식 식재료 구매 2"],
    ]);
    expect(wire.before).toBe("2026-12-24T05:10:12.345678Z");
  });
});
