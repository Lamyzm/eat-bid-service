import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

import { dataplaneDefault, LOAD_TARGET, loadWorkflowManifest, optionValue, runLoadTest } from "./load-test.mjs";
import { planArgoSmoke } from "./argo-smoke.mjs";

test("부하 시험은 smoke와 다른 클러스터에서 돌고 운영 context를 부르지 않는다", () => {
  assert.notEqual(LOAD_TARGET.cluster, "eatbid-smoke");
  const steps = planArgoSmoke({ target: LOAD_TARGET, extraImages: ["eatbid-server:load"] });
  for (const step of steps) assert.equal(step.args.includes("eatbid-prod"), false, step.label);
  for (const step of steps.filter((step) => step.command === "kubectl")) assert.equal(step.args.includes(LOAD_TARGET.context), true, step.label);
  assert.equal(steps.find((step) => step.label === "cluster").args[2], "eatbid-load");
  assert.equal(steps.find((step) => step.label === "import").args.includes("eatbid-server:load"), true);
});

test("secret 덮어쓰기는 그 secret의 값만 바꾸고 나머지는 smoke 더미 그대로다", () => {
  const steps = planArgoSmoke({ target: LOAD_TARGET, secretOverrides: { "eatbid-auth": { BETTER_AUTH_SECRET: "x".repeat(64) } } });
  const auth = steps.find((step) => step.label === "secret:eatbid-auth").args;
  assert.equal(auth.includes(`--from-literal=BETTER_AUTH_SECRET=${"x".repeat(64)}`), true);
  assert.equal(auth.includes("--from-literal=GOOGLE_CLIENT_ID=smoke"), true);
});

test("사람이 터미널에서 실행하지 않으면 시작하지 않는다", async () => {
  delete process.env.EATBID_LOAD_TEST_UNATTENDED;
  await assert.rejects(() => runLoadTest({ argv: [], stdinIsTty: false }), /사람이 터미널에서 직접/);
});

test("제출 manifest는 eatbid-load-test 템플릿을 부르고 매개변수를 문자열로 싣는다", () => {
  const manifest = loadWorkflowManifest({ scale: 0.5, duration: "2m", accounts: 200, data: "synthetic", calcVersion: "mart-r30", parserVersion: "eat-v7" });
  assert.match(manifest, /name: eatbid-load-test/);
  assert.match(manifest, /- name: load-scale\n {8}value: "0.5"/);
  assert.match(manifest, /- name: calc-version\n {8}value: "mart-r30"/);
});

test("수집 부하의 계산 version은 렌더한 eatbid-dataplane 템플릿 기본값에서 읽는다", () => {
  const rendered = execFileSync("kubectl", ["kustomize", "infra/envs/load"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.match(dataplaneDefault(rendered, "calc-version"), /^mart-r\d+$/);
  assert.match(dataplaneDefault(rendered, "parser-version"), /^eat-v\d+$/);
});

test("옵션은 값을 읽고 값이 빠지면 멈춘다", () => {
  assert.equal(optionValue(["--scale", "0.5"], "scale", "2"), "0.5");
  assert.equal(optionValue([], "scale", "2"), "2");
  assert.throws(() => optionValue(["--scale"], "scale", "2"), /값을 적으세요/);
});
