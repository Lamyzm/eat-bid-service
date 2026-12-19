import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import { backfillWorkflow, ENTRYPOINT, parseArgs, parseDate, runningManualBackfills } from "./argo-backfill.mjs";

describe("손 백필 제출", () => {
  test("진입점과 mode를 함께 backfill로 채운 Workflow 하나를 만든다", () => {
    const workflow = backfillWorkflow({ start: "20251101", end: "20251130" });
    assert.equal(workflow.spec.entrypoint, "backfill-pipeline");
    assert.deepEqual(workflow.spec.workflowTemplateRef, { name: "eatbid-dataplane" });
    assert.deepEqual(workflow.spec.arguments.parameters, [
      { name: "mode", value: "backfill" },
      { name: "start-date", value: "20251101" },
      { name: "end-date", value: "20251130" },
    ]);
    assert.equal(workflow.metadata.generateName, "eatbid-backfill-20251101-20251130-");
  });

  test("진입점 이름이 WorkflowTemplate에 실제로 있는 template이다", () => {
    const template = readFileSync(new URL("../../infra/base/workflows/workflow-template.yaml", import.meta.url), "utf8");
    assert.match(template, new RegExp(`^    - name: ${ENTRYPOINT}$`, "m"));
  });

  test("날짜가 없거나 달력에 없거나 뒤바뀌면 거절한다", () => {
    assert.throws(() => parseArgs(["--start", "20251101"]), /--end/);
    assert.throws(() => parseDate("20250231", "--start"), /달력에 없는/);
    assert.throws(() => parseDate("2025-11-01", "--start"), /여덟 자리/);
    assert.throws(() => parseArgs(["--start", "20251130", "--end", "20251101"]), /늦다/);
  });

  test("--submit을 주지 않으면 제출하지 않는 것이 기본이다", () => {
    const options = parseArgs(["--", "--start", "20251101", "--end", "20251130"]);
    assert.equal(options.submit, false);
    assert.equal(options.context, "eatbid-prod");
    assert.equal(parseArgs(["--start", "20251101", "--end", "20251130", "--submit"]).submit, true);
  });

  test("끝나지 않은 손 백필만 겹침으로 센다", () => {
    const list = {
      items: [
        { metadata: { name: "a" }, spec: { entrypoint: "backfill-pipeline" }, status: { phase: "Running" } },
        { metadata: { name: "b" }, spec: { entrypoint: "backfill-pipeline" }, status: { phase: "Error" } },
        { metadata: { name: "c" }, spec: { entrypoint: "advancing-backfill-pipeline" }, status: { phase: "Running" } },
        { metadata: { name: "d" }, spec: { entrypoint: "backfill-pipeline" }, status: {} },
      ],
    };
    assert.deepEqual(runningManualBackfills(list), ["a", "d"]);
  });
});
