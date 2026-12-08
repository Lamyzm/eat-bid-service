/** @module 책임: 사람이 내는 ad hoc 백필 Workflow를 진입점·mode·날짜가 빠짐없이 채워진 한 모양으로만 만들고 제출한다(#362, ADR 0087). */
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// 손 YAML이나 `argo submit`에서 진입점을 비우면 정시 수집의 source semaphore key를 잡아 수집과 다퉜다(2026-09-10).
// 템플릿은 이제 진입점 없는 제출을 거부한다. 이 스크립트는 남은 실수(mode를 안 바꿈, 날짜 뒤바뀜, 같은 백필 두 번)를 막는다.
export const ENTRYPOINT = "backfill-pipeline";
export const TEMPLATE = "eatbid-dataplane";
export const NAMESPACE = "eatbid";
export const DEFAULT_CONTEXT = "eatbid-prod";

const USAGE = `사용: pnpm ops:backfill -- --start YYYYMMDD --end YYYYMMDD [--submit] [--context ${DEFAULT_CONTEXT}]
  --submit이 없으면 낼 매니페스트만 보여 준다. 운영 제출은 --submit을 줄 때만 한다.`;

/** YYYYMMDD가 달력에 있는 날짜인지 본다. 20250231 같은 값은 CLI가 아니라 여기서 닫는다. */
export function parseDate(value, label) {
  if (typeof value !== "string" || !/^\d{8}$/.test(value)) {
    throw new Error(`${label}는 YYYYMMDD 여덟 자리여야 한다: ${value ?? "(없음)"}`);
  }
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(4, 6));
  const day = Number(value.slice(6, 8));
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    throw new Error(`${label}가 달력에 없는 날짜다: ${value}`);
  }
  return value;
}

export function parseArgs(argv) {
  const options = { submit: false, context: DEFAULT_CONTEXT, start: undefined, end: undefined };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--") continue;
    if (argument === "--submit") options.submit = true;
    else if (argument === "--start") options.start = argv[++index];
    else if (argument === "--end") options.end = argv[++index];
    else if (argument === "--context") options.context = argv[++index];
    else throw new Error(`모르는 인자: ${argument}\n${USAGE}`);
  }
  const start = parseDate(options.start, "--start");
  const end = parseDate(options.end, "--end");
  if (start > end) throw new Error(`--start(${start})가 --end(${end})보다 늦다`);
  if (!options.context) throw new Error("--context가 비었다");
  return { ...options, start, end };
}

/** 낼 Workflow 하나. 진입점과 mode를 같이 바꿔야 backfill 전용 semaphore key를 잡는다(EAT-164). */
export function backfillWorkflow({ start, end }) {
  return {
    apiVersion: "argoproj.io/v1alpha1",
    kind: "Workflow",
    metadata: {
      generateName: `eatbid-backfill-${start}-${end}-`,
      namespace: NAMESPACE,
      labels: { "eatbid.net/submitted-by": "ops-backfill" },
    },
    spec: {
      workflowTemplateRef: { name: TEMPLATE },
      entrypoint: ENTRYPOINT,
      arguments: {
        parameters: [
          { name: "mode", value: "backfill" },
          { name: "start-date", value: start },
          { name: "end-date", value: end },
        ],
      },
    },
  };
}

/** 아직 끝나지 않은 손 백필 이름들. 같은 key를 나눠 쓰는 둘을 겹쳐 내면 둘 다 느려지고 진도를 읽기 어렵다. */
export function runningManualBackfills(workflowList) {
  const items = Array.isArray(workflowList?.items) ? workflowList.items : [];
  return items
    .filter((workflow) => workflow?.spec?.entrypoint === ENTRYPOINT)
    .filter((workflow) => !["Succeeded", "Failed", "Error"].includes(workflow?.status?.phase))
    .map((workflow) => workflow.metadata.name);
}

function kubectl(context, args, input) {
  return spawnSync("kubectl", ["--context", context, "-n", NAMESPACE, ...args], {
    encoding: "utf8",
    input,
  });
}

export function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const manifest = `${JSON.stringify(backfillWorkflow(options), null, 2)}\n`;
  if (!options.submit) {
    process.stdout.write(manifest);
    process.stdout.write(`\n# 확인했으면 같은 명령에 --submit을 붙여 ${options.context}에 낸다.\n`);
    return 0;
  }
  const listed = kubectl(options.context, ["get", "workflows", "-o", "json"]);
  if (listed.status !== 0) throw new Error(`Workflow 목록을 못 읽었다:\n${listed.stderr}`);
  const running = runningManualBackfills(JSON.parse(listed.stdout));
  if (running.length > 0) {
    throw new Error(`끝나지 않은 손 백필이 있다: ${running.join(", ")}. 끝난 뒤 다시 낸다.`);
  }
  const created = kubectl(options.context, ["create", "-f", "-", "-o", "name"], manifest);
  if (created.status !== 0) throw new Error(`제출 실패:\n${created.stderr}`);
  process.stdout.write(`${created.stdout.trim()}를 냈다. 진행: kubectl --context ${options.context} -n ${NAMESPACE} get ${created.stdout.trim()}\n`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    process.exitCode = main();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
