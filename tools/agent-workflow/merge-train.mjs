/** @module 책임: strict main 아래에서 자동 병합을 켠 PR을 한 번에 하나씩 최신화해, 사람이 update-branch를 누르지 않아도 병합 열차가 CI 속도로 흐르게 한다(ADR 0112 1단계). */
import { spawnSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";


/**
 * 열차에 탄 PR 하나의 상태를 가른다. 순수 함수다.
 *
 * 왜 자동 병합을 켠 PR만 보는가: 열차는 "초록이면 병합해도 된다"는 결정을 대신하지 않는다. 그 결정은 PR을 연
 * 사람이나 총괄이 자동 병합을 켜는 것으로 이미 내렸고, 열차는 그 뒤의 손일(최신화 순서)만 맡는다.
 *
 * required check 이름은 ruleset에서 읽어 넘겨받는다. 여기에 이름을 다시 적으면 ruleset과 어긋나는 둘째 목록이 생긴다.
 */
export function classifyPullRequest(pr, requiredChecks) {
  if (pr.isDraft || !pr.autoMerge) return "excluded";
  if (pr.mergeStateStatus === "DIRTY") return "conflict";
  const verdicts = requiredChecks.map((name) => latestConclusion(pr.checks, name));
  const required = verdicts.some((verdict) => verdict === "failure")
    ? "failure"
    : verdicts.every((verdict) => verdict === "success")
      ? "success"
      : "pending";
  if (pr.mergeStateStatus === "BEHIND") return `behind-${required}`;
  if (required === "failure") return "failing";
  if (required === "pending") return "running";
  // 초록인데 병합 가능 상태가 아니면(아직 계산 중인 UNKNOWN, 다른 규칙에 막힌 BLOCKED) 곧 병합될 PR로 보지 않는다.
  // 그런 PR을 기다리면 열차가 이유 없이 선다.
  return ["CLEAN", "HAS_HOOKS", "UNSTABLE"].includes(pr.mergeStateStatus) ? "ready" : "unsettled";
}

/**
 * 같은 이름의 check가 여럿이면(다시 돌림, 새 회차) 하나라도 끝나지 않았으면 pending이다 — 다시 돌린 회차는 아직
 * 시작 시각이 없어 시각 정렬로는 옛 결과에 가려진다. 모두 끝났으면 가장 늦게 시작한 것을 본다.
 * 성공·건너뜀·중립 말고는 모두 실패로 친다 — 취소된 required check도 병합을 막기 때문이다.
 */
function latestConclusion(checks, name) {
  const named = checks.filter((check) => check.name === name);
  if (named.length === 0 || named.some((check) => check.status !== "COMPLETED")) return "pending";
  const latest = named
    .sort((left, right) => String(left.startedAt ?? "").localeCompare(String(right.startedAt ?? "")))
    .at(-1);
  return ["SUCCESS", "SKIPPED", "NEUTRAL"].includes(latest.conclusion) ? "success" : "failure";
}

/**
 * 이번 차례에 할 일을 고른다. 순수 함수다.
 *
 * 왜 한 번에 하나인가: strict ruleset에서는 병합 하나가 남은 PR을 모두 BEHIND로 만든다. 여럿을 동시에 최신화하면
 * 첫 병합 순간 나머지 회차는 버려지고, 그 회차들이 runner 20자리를 먼저 차지해 남은 일까지 기다리게 한다(#529·#577 실측).
 * 그래서 최신 main 위에서 CI가 도는 PR(running)이나 곧 병합될 PR(ready)이 있으면 기다린다.
 *
 * 방금 최신화한 PR(`lastUpdate`)은 `graceMinutes` 동안 앞을 막는 것으로 친다. update-branch는 비동기라 GitHub가 한동안
 * 옛 상태(BEHIND·옛 초록)를 돌려주고, 그 틈에 다른 PR을 또 최신화하면 한 번에 하나가 깨진다.
 *
 * 오래 멈춘 PR이 열차 전체를 막지 않도록, 같은 PR이 `stallMinutes`를 넘게 앞을 막고 있으면 막는 것으로 치지 않는다.
 * CI job 시한이 모두 30분 이하라 정상 회차는 그 안에 끝난다.
 */
export function planTrainStep({
  pullRequests,
  requiredChecks,
  blockingSince = {},
  lastUpdate = undefined,
  now = Date.now(),
  stallMinutes = 40,
  graceMinutes = 3,
}) {
  const rows = pullRequests.map((pr) => ({ pr, state: classifyPullRequest(pr, requiredChecks) }));
  const blocking = rows.filter(({ state }) => state === "running" || state === "ready");
  const live = blocking.filter(({ pr }) => {
    const since = blockingSince[pr.number];
    return since === undefined || (now - since) / 60_000 < stallMinutes;
  });
  const stalled = blocking.filter((row) => !live.includes(row)).map(({ pr }) => pr.number);
  const conflicts = rows.filter(({ state }) => state === "conflict").map(({ pr }) => pr.number);
  const inFlight = live.map(({ pr }) => pr.number);
  const justUpdated =
    lastUpdate &&
    (now - lastUpdate.at) / 60_000 < graceMinutes &&
    pullRequests.some((pr) => pr.number === lastUpdate.number);
  if (justUpdated && !inFlight.includes(lastUpdate.number)) inFlight.push(lastUpdate.number);
  if (inFlight.length > 0) return { action: "wait", inFlight, stalled, conflicts };
  // 먼저 연 PR이 먼저 탄다. 번호는 저장소 안에서 단조 증가하므로 여는 시각과 같은 순서다.
  const next = rows
    .filter(({ state }) => state === "behind-success")
    .sort((left, right) => left.pr.number - right.pr.number)[0];
  if (next) return { action: "update", number: next.pr.number, headSha: next.pr.headSha, stalled, conflicts };
  return { action: "idle", stalled, conflicts };
}

/** GraphQL statusCheckRollup의 CheckRun·StatusContext를 같은 꼴로 편다. */
export function normalizeChecks(rollup = []) {
  return rollup.map((item) =>
    item.__typename === "StatusContext"
      ? {
          name: item.context,
          status: item.state === "PENDING" || item.state === "EXPECTED" ? "IN_PROGRESS" : "COMPLETED",
          conclusion: item.state,
          startedAt: item.createdAt,
        }
      : { name: item.name, status: item.status, conclusion: item.conclusion, startedAt: item.startedAt },
  );
}

function gh(args) {
  const result = spawnSync("gh", args, { encoding: "utf8", shell: false, windowsHide: true, maxBuffer: 64 << 20 });
  if (result.status !== 0) throw new Error(`gh ${args.slice(0, 3).join(" ")} 실패: ${(result.stderr || "").trim()}`);
  return result.stdout;
}

/** 서버가 강제하는 required check 이름을 main 규칙에서 읽는다. */
function readRequiredChecks(repository) {
  const rules = JSON.parse(gh(["api", `repos/${repository}/rules/branches/main`]));
  const names = rules
    .filter((rule) => rule.type === "required_status_checks")
    .flatMap((rule) => rule.parameters.required_status_checks.map((check) => check.context));
  if (names.length === 0) throw new Error("main 규칙에서 required check를 찾지 못했습니다. 열차는 판정 기준 없이 돌지 않습니다.");
  return names;
}

// gh pr list는 최신순이라 한도에 닿으면 가장 먼저 연 PR, 곧 열차의 맨 앞이 잘린다. 닿으면 판정하지 않는다.
const PULL_REQUEST_LIMIT = 200;

function readPullRequests(repository) {
  const fields = "number,isDraft,autoMergeRequest,mergeStateStatus,headRefOid,statusCheckRollup";
  const rows = JSON.parse(
    gh(["pr", "list", "-R", repository, "--base", "main", "--state", "open", "--limit", String(PULL_REQUEST_LIMIT), "--json", fields]),
  );
  if (rows.length >= PULL_REQUEST_LIMIT) {
    throw new Error(`열린 PR이 ${PULL_REQUEST_LIMIT}개 이상이라 가장 먼저 연 PR이 잘렸을 수 있습니다. 이번 차례는 판정하지 않습니다.`);
  }
  return rows.map((row) => ({
    number: row.number,
    isDraft: row.isDraft,
    autoMerge: row.autoMergeRequest != null,
    mergeStateStatus: row.mergeStateStatus,
    headSha: row.headRefOid,
    checks: normalizeChecks(row.statusCheckRollup),
  }));
}

function describe(plan) {
  const tail = [
    plan.stalled.length ? `오래 멈춤 #${plan.stalled.join(", #")}` : "",
    plan.conflicts.length ? `충돌 #${plan.conflicts.join(", #")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const head =
    plan.action === "wait"
      ? `기다림: #${plan.inFlight.join(", #")}가 최신 main 위에서 도는 중`
      : plan.action === "update"
        ? `최신화: #${plan.number}`
        : "할 일 없음: 최신화를 기다리는 초록 PR이 없다";
  return tail ? `${head} (${tail})` : head;
}

/**
 * `pnpm workflow:train [--once | --dry-run] [--minutes N]`. `--dry-run`은 한 번 판정만 찍고 아무것도 바꾸지 않는다. 사람(총괄 세션)의 gh 인증으로 돈다.
 *
 * 왜 GitHub Actions가 아니라 사람 인증인가: `GITHUB_TOKEN`으로 update-branch를 하면 그 push의 PR 회차는 승인 대기로
 * 멈추고, `workflow_dispatch`로 돌린 회차는 required check로 인정되지 않는다(GitHub 공식 문서, #577). 사람 인증으로
 * 한 최신화는 손으로 누른 것과 같은 `pull_request` 회차를 띄운다. 새 자격(App·PAT)을 만들지 않는다.
 *
 * 끝없이 돌지 않는다. 마감(기본 240분)에 닿으면 그때의 상태를 남기고 멈춘다.
 */
export async function runMergeTrain({ args = [] } = {}) {
  const once = args.includes("--once");
  const dryRun = args.includes("--dry-run");
  const minutesIndex = args.indexOf("--minutes");
  const minutesText = minutesIndex >= 0 ? String(args[minutesIndex + 1] ?? "") : "240";
  if (!/^[1-9]\d*$/u.test(minutesText)) throw new Error("--minutes는 양의 정수여야 합니다.");
  const minutes = Number.parseInt(minutesText, 10);
  const repository = gh(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]).trim();
  const deadline = Date.now() + minutes * 60_000;
  const blockingSince = {};
  let lastUpdate;
  let last = "";
  let lastPrintedAt = 0;
  for (;;) {
    const now = Date.now();
    let line;
    try {
      // 규칙은 차례마다 다시 읽는다. 열차가 도는 동안 ruleset이 바뀌어도 옛 목록으로 판정하지 않게 한다.
      const requiredChecks = readRequiredChecks(repository);
      const pullRequests = readPullRequests(repository);
      for (const pr of pullRequests) {
        const state = classifyPullRequest(pr, requiredChecks);
        if (state === "running" || state === "ready") blockingSince[pr.number] ??= now;
        else delete blockingSince[pr.number];
      }
      const plan = planTrainStep({ pullRequests, requiredChecks, blockingSince, lastUpdate, now });
      line = describe(plan);
      if (plan.action === "update" && !dryRun) {
        // expected_head_sha: 그 사이 세션이 새 커밋을 올렸으면 GitHub가 거절한다. 다음 차례에 다시 본다.
        try {
          gh(["api", "-X", "PUT", `repos/${repository}/pulls/${plan.number}/update-branch`, "-f", `expected_head_sha=${plan.headSha}`]);
          lastUpdate = { number: plan.number, at: now };
        } catch (error) {
          line = `${line} — 최신화 거절: ${error.message}`;
        }
      }
    } catch (error) {
      // 조회 한 번이 실패했다고 열차를 멈추지 않는다. 판정 없이 다음 차례에 다시 본다.
      line = `조회 실패, 다음 차례에 다시 본다: ${error.message}`;
    }
    // 같은 상태라도 10분마다 다시 찍는다. 조회 실패·한도 초과로 멈춘 열차가 말없이 서 있지 않게 한다.
    if (line !== last || now - lastPrintedAt >= 10 * 60_000) {
      lastPrintedAt = now;
      process.stdout.write(`${new Date(now).toISOString()} ${dryRun ? "[판정만] " : ""}${line}\n`);
    }
    last = line;
    if (once || dryRun) return;
    if (Date.now() > deadline) {
      process.stdout.write(`마감 ${minutes}분에 닿아 멈춘다. 마지막 상태: ${line}\n`);
      return;
    }
    await sleep(30_000);
  }
}
