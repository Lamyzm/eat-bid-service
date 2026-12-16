import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PgDialect } from "drizzle-orm/pg-core";

import { LEARNED_PICK_OBSERVABLE_INPUTS } from "../../domain/learned-pick-table";
import { LEARNED_PICK_INPUT_COMPARISONS, LEARNED_PICK_VALUE_MART, learnedPickValuesQuery } from "./learned-pick-queries";

const shared = JSON.parse(readFileSync(join(import.meta.dir, "../../../../../../../tools/learned-pick/observable-inputs.json"), "utf8")) as {
  readonly inputs: readonly string[];
};

describe("학습 맞춤 입력 열 비교", () => {
  test("서버가 견주는 열은 dataplane과 함께 보는 공유 목록과 이름·순서가 같다", () => {
    // 목록에 열이 늘었는데 서버 비교가 없으면 그 열만 바뀐 공고에 옛 값을 낸다. 반대면 바뀌지 않은 공고를 괜히 물린다.
    expect([...LEARNED_PICK_OBSERVABLE_INPUTS]).toEqual<string[]>([...shared.inputs]);
    expect(Object.keys(LEARNED_PICK_INPUT_COMPARISONS)).toEqual([...shared.inputs]);
  });

  test("값 줄 조회는 한 문장에서 값 mart의 활성 build와 업체 묶음·공고를 묶고 열마다 비교식을 넣는다", () => {
    const rendered = new PgDialect().sqlToQuery(learnedPickValuesQuery({ supplierPartyIds: [1946n, 1947n], auctionAttemptIds: [11n, 12n] }));
    expect(rendered.params).toContain(LEARNED_PICK_VALUE_MART);
    expect(rendered.params).toContain("{1946,1947}");
    for (const role of ["eligibility_area", "item", "main_item_restriction", "certification_kind", "announcement_change_kind"]) {
      expect(rendered.params).toContain(role);
    }
    expect(rendered.sql).toContain("source_category_label is null");
    expect(rendered.sql).toContain("is not distinct from");
  });
});
