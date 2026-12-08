/** @module 책임: 릴리스가 운영에 반영됐는지 서버 빌드 헤더로 기다린 뒤 공개 주소의 주요 화면·API와 기계 토큰으로 장부 조회의 응답 코드·시간을 재고, 실패를 issue 하나에 쌓는 배포 후 확인 절차를 소유한다. */
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

/** 서버가 모든 응답에 붙이는 빌드 커밋 헤더다(apps/server create-app). 이 값이 바뀌면 새 서버 파드가 응답한다. */
export const BUILD_HEADER = "x-eatbid-build";
export const FAILURE_ISSUE_TITLE = "배포 후 확인 실패: 운영 응답이 기대와 다르다";
/** 화면 응답 예산. 장부 조회의 웹 예산(3초)과 같게 둔다. GitHub 미국 runner에서 재므로 왕복 지연이 들어 있다. */
export const BUDGET_MS = 3_000;
const ATTEMPTS = 3;

/**
 * 로그인 없이 볼 수 있는 확인 목록이다. 보호 화면은 로그인으로 보내는지(307)만 본다 — 그 응답도 web 파드의
 * proxy와 세션 판정을 거치므로 web이 살아 있다는 뜻이다. 로그인한 화면(장부)은 인증 방식이 정해진 뒤 더한다(#349).
 */
export const SMOKE_CHECKS = [
  { label: "로그인 화면", path: "/login", status: 200 },
  { label: "보호 화면이 로그인으로 보낸다", path: "/work", status: 307, location: /^\/login\?next=/u },
  { label: "첫 화면이 로그인으로 보낸다", path: "/", status: 307, location: /^\/login\?next=/u },
  { label: "인증 API(서버)", path: "/api/auth/get-session", status: 200 },
];

/**
 * 장부 조회 경로다. 권위는 `packages/contracts`의 `getBusinessAuctionLedger` operation이고, 이 스크립트는 의존성 설치 없이 도는
 * job에서 돌아 계약 패키지를 읽지 못한다. 그래서 같은 경로를 여기 적고 `post-deploy-check.test.mjs`가 계약 파일과의 일치를 지킨다.
 */
export function ledgerPath({ businessId, fromMonth, throughMonth }) {
  return `/api/v1/me/businesses/${encodeURIComponent(businessId)}/auction-ledger?fromMonth=${fromMonth}&throughMonth=${throughMonth}`;
}

/** 이번 KST 달을 포함한 지난 12달이다. 사장님 성적 화면이 여는 가장 넓은 창이라 가장 무거운 조회를 잰다. */
export function kstLedgerWindow(instant) {
  const [year, month] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" })
    .format(instant).split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1 - 11, 1));
  const text = (y, m) => `${y}-${String(m).padStart(2, "0")}`;
  return { fromMonth: text(start.getUTCFullYear(), start.getUTCMonth() + 1), throughMonth: text(year, month) };
}

/**
 * 장부 확인을 할 수 있는지 낸다. 토큰과 사업장 id는 사용자가 마지막에 등록한다(docs/operations/machine-credential.md). 둘 다
 * 없으면 아직 등록 전이라 건너뛰고 경고한다. 하나만 있으면 등록이 반쯤 된 것이라 그 사실을 경고에 적는다 — 실패로 보지 않는다.
 */
export function judgeLedgerSetup({ token, businessId }) {
  if (token && /^[1-9][0-9]*$/u.test(businessId ?? "")) return { run: true };
  if (!token && !businessId) return { run: false, warning: "장부 확인을 건너뛴다: EATBID_PROBE_TOKEN secret과 EATBID_PROBE_BUSINESS_ID 변수가 아직 없다." };
  return { run: false, warning: "장부 확인을 건너뛴다: EATBID_PROBE_TOKEN과 EATBID_PROBE_BUSINESS_ID 중 하나가 없거나 사업장 id가 숫자가 아니다." };
}

/**
 * 공개 서버가 지금 어느 커밋인지로 반영 상태를 낸다. 더 새 릴리스가 먼저 반영됐으면(빌드가 줄을 서도 Argo
 * polling 사이에 둘이 겹칠 수 있다) 이 릴리스는 그 안에 들어 있으므로 반영된 것으로 본다.
 */
export function judgeRollout({ releaseSha, servedSha, relation }) {
  if (servedSha === releaseSha) return "deployed";
  if (servedSha && relation === "ahead") return "superseded";
  return "waiting";
}

/**
 * 확인 하나는 세 번 중 한 번이라도 코드와 예산을 맞추면 통과다. 미국 runner에서 집 회선까지의 한 번 흔들림으로
 * 사람을 부르지 않기 위해서다. 세 번 다 틀리면 그 실패는 사용자도 겪는다.
 */
export function judgeSmoke(results) {
  const failures = [];
  for (const { check, attempts } of results) {
    const passed = attempts.some((attempt) => attempt.status === check.status
      && attempt.ms <= BUDGET_MS
      && (!check.location || check.location.test(attempt.location ?? "")));
    if (passed) continue;
    const seen = attempts
      .map((attempt) => attempt.error ? `오류 ${attempt.error}` : `${attempt.status} ${Math.round(attempt.ms)}ms${attempt.location ? ` → ${attempt.location}` : ""}`)
      .join(", ");
    failures.push(`${check.label} \`${check.path}\`: 기대 ${check.status}·${BUDGET_MS}ms 이내, 실제 ${seen}`);
  }
  return { ok: failures.length === 0, failures };
}

/**
 * 반영을 마감까지 못 본 경우의 판정이다. 자동 릴리스(dispatch)는 Argo auto-sync가 켜져 있다는 전제라 실패다.
 * 사람이 태그한 릴리스(push)는 마이그레이션 릴리스일 수 있고, 그 절차는 auto-sync를 끄고 사람이 동기화 시각을
 * 고르므로 이 job이 기다릴 수 없다 — 경고만 남긴다.
 */
export function judgeTimeout({ event }) {
  return event === "workflow_dispatch" ? "fail" : "warn";
}

export function composeFailureNote({ version, releaseSha, runUrl, reason, failures }) {
  const lines = [
    `## ${version} (${releaseSha.slice(0, 8)})`,
    "",
    reason,
    ...failures.map((failure) => `- ${failure}`),
    "",
    `확인 회차: ${runUrl}`,
    "",
    "자동으로 되돌리지 않는다(마이그레이션은 되돌릴 수 없고, promote는 옛 릴리스로 되감지 않는다). 되돌릴 일이면 되돌리는 PR을 병합한다.",
  ];
  return lines.join("\n");
}

async function probe(origin, check, fetchImpl) {
  const attempts = [];
  for (let index = 0; index < ATTEMPTS; index += 1) {
    const started = performance.now();
    try {
      const response = await fetchImpl(`${origin}${check.path}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
        ...(check.authorization ? { headers: { authorization: check.authorization } } : {}),
      });
      await response.arrayBuffer();
      attempts.push({ status: response.status, ms: performance.now() - started, location: response.headers.get("location") ?? undefined });
    } catch (error) {
      attempts.push({ status: 0, ms: performance.now() - started, error: error instanceof Error ? error.message : String(error) });
    }
    const last = attempts.at(-1);
    if (last.status === check.status && last.ms <= BUDGET_MS) break;
  }
  return { check, attempts };
}

/**
 * 반영을 기다린 뒤 확인 목록을 돈다. 원격 호출(fetch, GitHub compare)은 주입받아 시험에서 바꾼다.
 * 반환: { outcome: "ok" | "fail" | "warn", reason, failures }
 */
export async function runPostDeployCheck({
  origin, releaseSha, event, deadlineMs, pollMs = 15_000, ledger = { token: undefined, businessId: undefined }, now = () => new Date(),
  fetchImpl = fetch, compare, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), log = () => {},
}) {
  const until = performance.now() + deadlineMs;
  let servedSha;
  for (;;) {
    try {
      const response = await fetchImpl(`${origin}/api/auth/get-session`, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
      await response.arrayBuffer();
      servedSha = response.headers.get(BUILD_HEADER) ?? undefined;
    } catch (error) {
      servedSha = undefined;
      log(`서버 응답 없음: ${error instanceof Error ? error.message : String(error)}`);
    }
    const relation = servedSha && servedSha !== releaseSha ? compare(releaseSha, servedSha) : undefined;
    const rollout = judgeRollout({ releaseSha, servedSha, relation });
    log(`운영 서버 ${servedSha?.slice(0, 8) ?? "알 수 없음"} → ${rollout}`);
    if (rollout !== "waiting") break;
    if (performance.now() + pollMs > until) {
      const outcome = judgeTimeout({ event });
      return {
        outcome,
        reason: `마감(${Math.round(deadlineMs / 60_000)}분)까지 운영 서버가 이 릴리스로 바뀌지 않았다. 마지막 응답 커밋: ${servedSha ?? "없음"}. Argo auto-sync가 꺼졌거나 롤아웃이 멈췄는지 본다.`,
        failures: [],
      };
    }
    await sleep(pollMs);
  }

  const checks = [...SMOKE_CHECKS];
  const setup = judgeLedgerSetup(ledger);
  const warnings = setup.warning ? [setup.warning] : [];
  if (setup.run) {
    checks.push({
      label: "장부 조회(기계 토큰)",
      path: ledgerPath({ businessId: ledger.businessId, ...kstLedgerWindow(now()) }),
      status: 200,
      authorization: `Bearer ${ledger.token}`,
    });
  }
  const results = [];
  for (const check of checks) results.push(await probe(origin, check, fetchImpl));
  const verdict = judgeSmoke(results);
  for (const { check, attempts } of results) {
    log(`${check.label} ${check.path}: ${attempts.map((attempt) => `${attempt.status} ${Math.round(attempt.ms)}ms`).join(", ")}`);
  }
  return verdict.ok
    ? { outcome: "ok", reason: "반영 확인, 주요 화면·API가 예산 안에 응답한다.", failures: [], warnings }
    : { outcome: "fail", reason: "반영은 됐지만 주요 화면·API가 기대와 다르게 응답한다.", failures: verdict.failures, warnings };
}

function gh(args, { input } = {}) {
  const result = spawnSync("gh", args, { encoding: "utf8", input, shell: false, windowsHide: true });
  return { ok: result.status === 0, stdout: (result.stdout ?? "").trim(), stderr: (result.stderr ?? "").trim() };
}

/** 열린 실패 issue가 있으면 댓글로 쌓고, 없으면 연다. 실패가 이어지는 동안 issue가 늘지 않게 한다. */
function reportFailure({ repository, body }) {
  const open = gh(["issue", "list", "--repo", repository, "--state", "open", "--search", `"${FAILURE_ISSUE_TITLE}" in:title`, "--json", "number", "--jq", ".[0].number // empty"]);
  if (open.ok && open.stdout) {
    gh(["issue", "comment", open.stdout, "--repo", repository, "--body-file", "-"], { input: body });
    return `#${open.stdout}에 댓글`;
  }
  const created = gh(["issue", "create", "--repo", repository, "--title", FAILURE_ISSUE_TITLE, "--body-file", "-"], { input: body });
  return created.ok ? created.stdout : `issue 생성 실패: ${created.stderr}`;
}

async function main() {
  const repository = process.env.GITHUB_REPOSITORY;
  const releaseSha = process.env.EATBID_RELEASE_COMMIT;
  const version = process.env.EATBID_RELEASE_VERSION ?? "알 수 없는 버전";
  if (!repository || !/^[0-9a-f]{40}$/u.test(releaseSha ?? "")) throw new Error("GITHUB_REPOSITORY와 40자 EATBID_RELEASE_COMMIT이 필요합니다.");
  const runUrl = `${process.env.GITHUB_SERVER_URL}/${repository}/actions/runs/${process.env.GITHUB_RUN_ID}`;
  const compare = (base, head) => {
    const result = gh(["api", `repos/${repository}/compare/${base}...${head}`, "--jq", ".status"]);
    return result.ok ? result.stdout : undefined;
  };

  const result = await runPostDeployCheck({
    origin: process.env.EATBID_ORIGIN ?? "https://eatbid.net",
    releaseSha,
    event: process.env.GITHUB_EVENT_NAME,
    deadlineMs: Number(process.env.EATBID_ROLLOUT_DEADLINE_MINUTES ?? "25") * 60_000,
    compare,
    ledger: { token: process.env.EATBID_PROBE_TOKEN || undefined, businessId: process.env.EATBID_PROBE_BUSINESS_ID || undefined },
    log: (line) => process.stdout.write(`${line}\n`),
  });
  for (const warning of result.warnings ?? []) process.stdout.write(`::warning title=배포 후 확인::${warning}\n`);
  const summary = `### 배포 후 확인: ${result.outcome}\n\n${result.reason}\n${result.failures.map((failure) => `- ${failure}`).join("\n")}\n`;
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  process.stdout.write(summary);

  if (result.outcome === "warn") {
    process.stdout.write(`::warning title=배포 후 확인 생략::${result.reason}\n`);
    return;
  }
  if (result.outcome === "fail") {
    const where = reportFailure({ repository, body: composeFailureNote({ version, releaseSha, runUrl, ...result }) });
    process.stdout.write(`실패 기록: ${where}\n`);
    process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
