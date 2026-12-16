/**
 * @module 책임: 로컬 k3d에 운영과 같은 Argo·템플릿·DB 설정을 세우고 부하 시험 WorkflowTemplate(eatbid-load-test)을 한 번 돌려
 * operation별 p95 대조표를 남긴 뒤 클러스터를 지운다(ADR 0125 결정 5, #1016).
 *
 * 사람이 직접 누르는 명령이다. 이 PC의 CPU·디스크를 오래 쓰므로 사장님이 PC를 쓰지 않는 시간에 돌리고, 예약에 걸지 않는다.
 * 무거운 일 잠금 하나 아래에서만 돈다. 운영 context(eatbid-prod)를 한 번도 부르지 않는다 — 모든 호출이 부하 시험 context를 적는다.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

import { kubectl, planArgoSmoke, prepareCluster, run, waitFor } from "./argo-smoke.mjs";
import { locateRepository } from "./runtime.mjs";

export const LOAD_TARGET = Object.freeze({ cluster: "eatbid-load", context: "k3d-eatbid-load", overlay: "infra/envs/load" });
const DEFAULT_LOCK = "F:/eatbid-local/heavy-lock";

/** `--scale 0.5`처럼 받은 값을 읽는다. 없으면 기본값이다. */
export function optionValue(argv, name, fallback) {
  const index = argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--")) throw new Error(`--${name} 뒤에 값을 적으세요.`);
  return value;
}

/**
 * 제출할 Workflow다. 수집 부하로 부르는 eatbid-dataplane의 계산·해석 version은 렌더한 그 템플릿의 기본값을 그대로 넘긴다.
 */
export function loadWorkflowManifest({ scale, duration, accounts, data, calcVersion, parserVersion }) {
  const parameters = { "load-scale": scale, duration, accounts, data, "calc-version": calcVersion, "parser-version": parserVersion };
  return [
    "apiVersion: argoproj.io/v1alpha1",
    "kind: Workflow",
    "metadata:",
    "  generateName: eatbid-load-test-",
    "  namespace: eatbid",
    "spec:",
    "  workflowTemplateRef:",
    "    name: eatbid-load-test",
    "  arguments:",
    "    parameters:",
    ...Object.entries(parameters).flatMap(([name, value]) => [`      - name: ${name}`, `        value: ${JSON.stringify(String(value))}`]),
    "",
  ].join("\n");
}

/** 렌더한 overlay에서 eatbid-dataplane 템플릿의 기본 인자 하나를 읽는다. */
export function dataplaneDefault(rendered, name) {
  const template = rendered.split(/^---$/m).find((document) => /kind: WorkflowTemplate/.test(document) && /name: eatbid-dataplane\s/.test(document));
  if (template === undefined) throw new Error("렌더 결과에 eatbid-dataplane 템플릿이 없습니다.");
  const match = new RegExp(`- name: ${name}\\s*\\n(?:\\s*#.*\\n)*\\s*value: "?([^"\\n]+)"?`).exec(template);
  if (match === null) throw new Error(`eatbid-dataplane 템플릿에서 ${name} 기본값을 찾지 못했습니다.`);
  return match[1].trim();
}

export async function runLoadTest({ cwd = process.cwd(), argv = process.argv.slice(3), stdinIsTty = process.stdin.isTTY } = {}) {
  // 사람이 누르는 명령이라는 약속을 코드로 지킨다. 하네스를 고친 사람이 확인 한 번 돌릴 때만 환경 변수로 연다.
  if (!stdinIsTty && process.env.EATBID_LOAD_TEST_UNATTENDED !== "1") {
    throw new Error("부하 시험은 사람이 터미널에서 직접 실행합니다(이 PC의 CPU·디스크를 오래 씁니다).");
  }
  const root = locateRepository(cwd).worktreeRoot;
  if (!root) throw new Error("저장소 안에서 실행하세요.");
  const scale = optionValue(argv, "scale", "2");
  const duration = optionValue(argv, "duration", "10m");
  const accounts = optionValue(argv, "accounts", "1000");
  const out = optionValue(argv, "out", join(root, ".load-results"));
  const lock = optionValue(argv, "lock", process.env.EATBID_HEAVY_LOCK ?? DEFAULT_LOCK);
  const keep = argv.includes("--keep");
  const skipBuild = argv.includes("--skip-build");

  try {
    mkdirSync(lock);
  } catch {
    const owner = existsSync(join(lock, "owner.txt")) ? readFileSync(join(lock, "owner.txt"), "utf8").trim() : "(owner.txt 없음)";
    throw new Error(`무거운 일 잠금이 잡혀 있습니다: ${owner}. 끝난 뒤 다시 실행하세요.`);
  }
  const lockOwner = `load-test ${process.pid} ${new Date().toISOString()}`;
  writeFileSync(join(lock, "owner.txt"), lockOwner);

  const gitSha = run(root, "git", ["rev-parse", "HEAD"], { capture: true }).stdout.trim();
  try {
    const steps = planArgoSmoke({
      skipBuild,
      gitSha,
      target: LOAD_TARGET,
      extraBuilds: [
        { label: "build-server", command: "docker", args: ["build", "--build-arg", `GIT_SHA=${gitSha}`, "-t", "eatbid-server:load", "-f", "Dockerfile.server", "."] },
        { label: "build-load-runner", command: "docker", args: ["build", "-t", "eatbid-load-runner:load", "-f", "tools/load/Dockerfile", "."] },
      ],
      extraImages: ["eatbid-server:load", "eatbid-load-runner:load"],
      // 서버는 32자 이상 secret을 요구한다. 회차마다 새로 만들고 저장하지 않는다.
      secretOverrides: { "eatbid-auth": { BETTER_AUTH_SECRET: randomBytes(32).toString("hex") } },
    });
    prepareCluster(root, steps, LOAD_TARGET);

    const rendered = run(root, "kubectl", ["kustomize", LOAD_TARGET.overlay], { capture: true }).stdout;
    const manifest = loadWorkflowManifest({
      scale,
      duration,
      accounts,
      data: "synthetic",
      calcVersion: dataplaneDefault(rendered, "calc-version"),
      parserVersion: dataplaneDefault(rendered, "parser-version"),
    });
    process.stdout.write("▶ submit eatbid-load-test\n");
    const created = kubectl(root, ["create", "-f", "-", "-o", "name"], { capture: true, input: manifest }, LOAD_TARGET);
    if (created.status !== 0) throw new Error(`Workflow 제출 실패:\n${created.stderr}`);
    const name = created.stdout.split("/").pop();
    const finished = waitFor(root, "부하 시험 회차", () => {
      const json = kubectl(root, ["get", "workflow", name, "-o", "json"], { capture: true }, LOAD_TARGET).stdout;
      const workflow = json ? JSON.parse(json) : null;
      return ["Succeeded", "Failed", "Error"].includes(workflow?.status?.phase) ? workflow : null;
    }, { timeoutMs: 3 * 60 * 60 * 1000, intervalMs: 15_000 });

    const report = Object.values(finished.status?.nodes ?? {}).find((node) => node.displayName === "report");
    const pods = kubectl(root, ["get", "pods", "-l", `workflows.argoproj.io/workflow=${name}`, "-o", "json"], { capture: true }, LOAD_TARGET).stdout;
    const reportPod = JSON.parse(pods || "{\"items\":[]}").items
      .find((pod) => pod.metadata?.annotations?.["workflows.argoproj.io/node-id"] === report?.id)?.metadata?.name;
    const log = reportPod === undefined ? "" : kubectl(root, ["logs", reportPod, "-c", "main"], { capture: true }, LOAD_TARGET).stdout;
    // emissary가 같은 로그 사이사이에 자기 줄(`time=… level=INFO …`)을 섞는다. 그 줄을 걷어 요약 JSON 본문만 남긴다.
    const summary = log.split(/\r?\n/).filter((line) => !/^time=\S+ level=/.test(line)).join("\n").trim();
    mkdirSync(out, { recursive: true });
    const file = join(out, `${name}.json`);
    writeFileSync(file, summary || JSON.stringify({ phase: finished.status?.phase, message: finished.status?.message ?? null }));
    process.stdout.write(`${summary}\n결과: ${file} (회차 ${finished.status?.phase})\n`);
    if (finished.status?.phase !== "Succeeded") {
      // 회차가 실패하면 어느 단계가 왜 죽었는지와 그 파드 로그 끝을 남긴다. 클러스터는 곧 지워지므로 지금 읽지 않으면 원인이 사라진다.
      const items = JSON.parse(pods || "{\"items\":[]}").items;
      for (const node of Object.values(finished.status?.nodes ?? {})) {
        if (node.type !== "Pod" || node.phase === "Succeeded") continue;
        process.stdout.write(`✖ ${node.displayName}: ${node.phase} ${node.message ?? ""}\n`);
        const pod = items.find((item) => item.metadata?.annotations?.["workflows.argoproj.io/node-id"] === node.id)?.metadata?.name;
        if (pod !== undefined) process.stdout.write(`${kubectl(root, ["logs", pod, "-c", "main", "--tail", "40"], { capture: true }, LOAD_TARGET).stdout}\n`);
      }
      throw new Error(`부하 시험 회차가 ${finished.status?.phase}로 끝났습니다: ${finished.status?.message ?? ""}`);
    }
  } finally {
    if (keep) process.stdout.write(`클러스터를 남깁니다: kubectl --context ${LOAD_TARGET.context} -n eatbid ...\n`);
    else run(root, "k3d", ["cluster", "delete", LOAD_TARGET.cluster]);
    if (existsSync(join(lock, "owner.txt")) && readFileSync(join(lock, "owner.txt"), "utf8") === lockOwner) rmSync(lock, { recursive: true, force: true });
  }
}
