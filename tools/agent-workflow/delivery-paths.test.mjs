import assert from "node:assert/strict";
import test from "node:test";

import { judgeDeliveryPaths } from "./delivery-paths.mjs";

const pr = (changedPaths) => judgeDeliveryPaths({ event: "pull_request", changedPaths });

test("화면·서버 소스만 바뀐 PR은 Argo lint도 이미지 스캔도 돌리지 않는다", () => {
  assert.deepEqual(pr(["apps/web/src/app/page.tsx", "apps/server/src/main.ts", "docs/adr/README.md"]), { argo: false, image: false });
});

test("infra 아래가 바뀌면 Argo 엄격 lint를 돌린다 — v0.1.60·61은 릴리스에서야 lint에 걸렸다", () => {
  assert.deepEqual(pr(["infra/base/workflows/expectation-check.yaml"]), { argo: true, image: false });
  assert.deepEqual(pr(["infra/verify_argo_platform.py"]), { argo: true, image: false });
});

test("기반 이미지·의존성 잠금·Trivy 예외가 바뀌면 이미지 스캔을 돌린다", () => {
  for (const path of [
    "Dockerfile.web",
    "apps/dataplane/Dockerfile",
    "packages/db/Dockerfile",
    "pnpm-lock.yaml",
    "apps/server/package.json",
    "apps/dataplane/uv.lock",
    "apps/dataplane/pyproject.toml",
    ".trivyignore.yaml",
  ]) {
    assert.equal(pr([path]).image, true, path);
  }
});

test("검사를 정의하는 validate.yml이 바뀌면 둘 다 돌린다 — 검사를 고친 PR이 그 검사를 거치지 않고 병합되지 않게", () => {
  assert.deepEqual(pr([".github/workflows/validate.yml"]), { argo: true, image: true });
});

test("PR이 아닌 회차는 경로를 믿지 않고 Argo lint를 돌리며 이미지 스캔은 릴리스 빌드에 맡긴다", () => {
  assert.deepEqual(judgeDeliveryPaths({ event: "push", changedPaths: [] }), { argo: true, image: false });
  assert.deepEqual(judgeDeliveryPaths({ event: "workflow_dispatch", changedPaths: ["Dockerfile.web"] }), { argo: true, image: false });
});

test("merge queue 회차(merge_group)는 PR 회차처럼 큐 base 대비 바뀐 경로로 판정한다 — 병합 결과의 스캔을 릴리스로 미루지 않는다", () => {
  assert.deepEqual(judgeDeliveryPaths({ event: "merge_group", changedPaths: ["Dockerfile.web"] }), { argo: false, image: true });
  assert.deepEqual(judgeDeliveryPaths({ event: "merge_group", changedPaths: ["apps/web/src/app/page.tsx"] }), { argo: false, image: false });
});
