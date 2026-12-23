/** @module 책임: 읽은 전국 개찰 예정 수를 공개 응답 `IntakeOpeningsV1Response`로 옮기는 presenter다(#1243). */
import type { IntakeOpeningsV1Response } from "@eatbid/contracts";

import { codeReferenceWire, instantText, martBuildLineageWire } from "../../../../platform/http/wire";
import { INTAKE_OPENINGS_CALCULATION_VERSION, type IntakeOpenings } from "../../application/intake-openings";

export function toIntakeOpeningsResponse(openings: IntakeOpenings): IntakeOpeningsV1Response {
  const meta = {
    asOf: instantText(openings.asOf),
    lineage: martBuildLineageWire(openings.lineage),
    calculationVersion: INTAKE_OPENINGS_CALCULATION_VERSION,
  };
  const { opening } = openings;
  if (opening === null) return { kind: "none", meta };
  return {
    kind: "rows",
    day: opening.day,
    today: opening.today,
    total: opening.total,
    bySido: {
      sidos: opening.sidos.map((entry) => ({ sido: codeReferenceWire(entry.sido), shapeKeys: [...entry.shapeKeys], count: entry.count })),
      unknownRegionCount: opening.unknownRegionCount,
    },
    meta,
  };
}
