/** @module 책임: 릴리스가 운영에 반영됐는지 서버 빌드 헤더로 기다리며 그동안의 끊김을 재고, 반영된 뒤 공개 주소의 주요 화면·API 응답 코드와 시간, 정본·사이트맵 주소의 호스트를 확인하고, 실패를 issue 하나에 쌓는 배포 후 확인 절차를 소유한다. */
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

import { GAP_TARGETS, describeGaps, judgeGaps, takeSample } from "./rollout-gaps.mjs";

export const FAILURE_ISSUE_TITLE = "배포 후 확인 실패: 운영 응답이 기대와 다르다";
/** 화면 응답 예산. 장부 조회의 웹 예산(3초)과 같게 둔다. GitHub 미국 runner에서 재므로 왕복 지연이 들어 있다. */
export const BUDGET_MS = 3_000;
const ATTEMPTS = 3;
/** 끊김을 재는 간격. 15초마다 부르면 그보다 짧은 끊김을 볼 수 없다. */
const SAMPLE_INTERVAL_MS = 1_000;
/** 새 커밋을 처음 본 뒤 더 재는 시간. 옛 서버 파드의 종료와 화면 서버의 교체가 그 뒤에 올 수 있다. */
const SETTLE_MS = 120_000;
/** GitHub compare가 답하지 않았을 때 다시 묻는 간격. */
const COMPARE_RETRY_MS = 15_000;

/**
 * 로그인 없이 볼 수 있는 확인 목록이다. 보호 화면은 로그인으로 보내는지(307)만 본다 — 그 응답도 web 파드의
 * proxy와 세션 판정을 거치므로 web이 살아 있다는 뜻이다. 로그인한 화면(장부)은 인증 방식이 정해진 뒤 더한다(#349).
 * `/`는 첫 방문 랜딩(#478)이라 세션 없는 요청에 200으로 답한다. 로그인으로 보내면 랜딩이 빠진 것이므로 실패다(#622).
 */
export const SMOKE_CHECKS = [
  { label: "로그인 화면", path: "/login", status: 200 },
  { label: "보호 화면이 로그인으로 보낸다", path: "/work", status: 307, location: /^\/login\?next=/u },
  { label: "첫 화면(랜딩)", path: "/", status: 200 },
  { label: "인증 API(서버)", path: "/api/auth/get-session", status: 200 },
];

/**
 * 검색엔진·공유 미리보기가 읽는 절대 주소 자리다. 응답 코드만 보면 이 자리들이 다른 호스트(옛 도메인, 내부 주소,
 * `SITE_URL` 기본값)를 정본으로 선언해도 통과한다 — 다른 서비스에서 5만 개 넘는 주소가 다른 도메인을 정본으로
 * 선언한 채 200으로 통과한 일이 있다(새 프로젝트 가이드 출시 체크리스트 A, #573). 그래서 호스트를 읽어 단언한다.
 */
export const HOST_SOURCES = [
  { label: "사이트맵 주소", path: "/sitemap.xml", required: true },
  { label: "robots의 사이트맵 줄", path: "/robots.txt", required: true },
  { label: "로그인 화면의 공유 주소", path: "/login", required: false },
];
/** 한 자리에서 낼 어긋난 주소 줄의 상한. 호스트가 통째로 틀리면 사이트맵 주소마다 줄이 생겨 issue 본문 한도를 넘는다. */
export const MAX_LISTED_URLS = 5;

const META_HOST_KEYS = new Set(["canonical", "og:url", "og:image", "twitter:image"]);

function attribute(tag, name) {
  // 속성 이름 앞은 공백이어야 한다. 단어 경계로 찾으면 `data-rel`이 `rel`로 읽힌다. 값은 큰따옴표·작은따옴표 둘 다 읽는다.
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "iu").exec(tag);
  return match ? (match[1] ?? match[2]) : undefined;
}

/** 본문에서 호스트를 단언할 절대 주소를 뽑는다. 상대 주소는 그 응답의 호스트를 따르므로 볼 것이 없다. */
export function extractHostUrls(path, body) {
  if (path === "/sitemap.xml") return [...body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/giu)].map((match) => match[1]);
  if (path === "/robots.txt") return [...body.matchAll(/^\s*sitemap:\s*(\S+)/gimu)].map((match) => match[1]);
  const urls = [];
  for (const [tag] of body.matchAll(/<(?:link|meta)\b[^>]*>/giu)) {
    const key = attribute(tag, "rel") ?? attribute(tag, "property") ?? attribute(tag, "name");
    const value = attribute(tag, "href") ?? attribute(tag, "content");
    if (key && value && META_HOST_KEYS.has(key.toLowerCase()) && /^[a-z][a-z0-9+.-]*:/iu.test(value)) urls.push(value);
  }
  return urls;
}

/**
 * 공개 주소와 호스트·프로토콜이 다른 절대 주소를 실패로 낸다. 반드시 있어야 하는 자리가 비어도 실패다.
 * `seen`은 자리마다 본 응답(코드·오류)이다. 못 읽은 자리의 실패 줄에 붙여 리다이렉트인지 장애인지 가르게 한다.
 */
export function judgeHosts({ origin, bodies, seen = {} }) {
  const expected = new URL(origin);
  const failures = [];
  // 다른 호스트를 가리킨 줄이 있었는지. 못 읽은 자리(리다이렉트·장애)와 원인이 달라 이유 문장의 안내를 가른다.
  let wrongHost = false;
  for (const source of HOST_SOURCES) {
    const body = bodies[source.path];
    if (body === undefined) {
      if (source.required) {
        const trail = seen[source.path]?.length ? `(본 응답: ${seen[source.path].join(", ")})` : "";
        failures.push(`${source.label} \`${source.path}\`: 200 본문을 읽지 못했다${trail}`);
      }
      continue;
    }
    const urls = extractHostUrls(source.path, body);
    if (source.required && urls.length === 0) failures.push(`${source.label} \`${source.path}\`: 절대 주소가 하나도 없다`);
    const wrong = [];
    for (const url of urls) {
      let actual;
      try {
        actual = new URL(url);
      } catch {
        wrong.push(`주소로 읽히지 않는다 ${url}`);
        continue;
      }
      if (actual.host !== expected.host || actual.protocol !== expected.protocol) {
        wrongHost = true;
        wrong.push(`${expected.protocol}//${expected.host}가 아닌 ${url}`);
      }
    }
    for (const line of wrong.slice(0, MAX_LISTED_URLS)) failures.push(`${source.label} \`${source.path}\`: ${line}`);
    if (wrong.length > MAX_LISTED_URLS) failures.push(`${source.label} \`${source.path}\`: 외 ${wrong.length - MAX_LISTED_URLS}건`);
  }
  return { ok: failures.length === 0, failures, wrongHost };
}

async function readBody(origin, path, fetchImpl) {
  const seen = [];
  for (let index = 0; index < ATTEMPTS; index += 1) {
    try {
      const response = await fetchImpl(`${origin}${path}`, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
      const text = await response.text();
      if (response.status === 200) return { body: text, seen };
      const location = response.headers.get("location");
      seen.push(`${response.status}${location ? ` → ${location}` : ""}`);
    } catch (error) {
      // 한 번 흔들림으로 사람을 부르지 않는다. 세 번 다 못 읽으면 judgeHosts가 본 응답과 함께 필수 자리를 실패로 낸다.
      seen.push(`오류 ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { body: undefined, seen };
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
      const response = await fetchImpl(`${origin}${check.path}`, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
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
 * 반영될 때까지 두 서버를 함께 부르며 표본을 쌓고, 새 커밋을 본 뒤에도 `settleMs`만큼 더 잰다. 반영 여부는 API 서버의
 * 빌드 헤더로 판정한다. 같은 두 커밋의 앞뒤 관계는 바뀌지 않으므로 서버 커밋이 바뀔 때만 GitHub에 묻는다.
 */
async function watchRollout({ origin, releaseSha, deadlineMs, settleMs, sampleMs, fetchImpl, compare, sleep, now, log }) {
  const until = now() + deadlineMs;
  const samples = new Map(GAP_TARGETS.map((target) => [target.key, []]));
  const gaps = () => describeGaps(GAP_TARGETS.map((target) => ({ target, verdict: judgeGaps(samples.get(target.key), now()) })));
  let comparedSha;
  let relation;
  let retryAt = 0;
  let logged;
  let settledAt;
  for (;;) {
    const tick = now();
    const taken = await Promise.all(GAP_TARGETS.map(async (target) => {
      const sample = await takeSample({ origin, target, fetchImpl, now });
      samples.get(target.key).push(sample);
      return sample;
    }));
    if (settledAt === undefined) {
      const servedSha = taken[GAP_TARGETS.findIndex((target) => target.key === "api")].build;
      if (servedSha && servedSha !== releaseSha && (servedSha !== comparedSha || (relation === undefined && now() >= retryAt))) {
        relation = compare(releaseSha, servedSha);
        comparedSha = servedSha;
        retryAt = now() + COMPARE_RETRY_MS;
      }
      const rollout = judgeRollout({ releaseSha, servedSha, relation: servedSha === comparedSha ? relation : undefined });
      const line = `운영 서버 ${servedSha?.slice(0, 8) ?? "알 수 없음"} → ${rollout}`;
      if (line !== logged) log(line);
      logged = line;
      if (rollout !== "waiting") settledAt = now() + settleMs;
      else if (now() + sampleMs > until) return { reflected: false, servedSha, gaps: gaps() };
    }
    if (settledAt !== undefined && now() >= settledAt) return { reflected: true, gaps: gaps() };
    await sleep(Math.max(0, sampleMs - (now() - tick)));
  }
}

/**
 * 반영을 기다린 뒤 확인 목록을 돈다. 원격 호출(fetch, GitHub compare)과 시계는 주입받아 시험에서 바꾼다.
 * `gaps`는 기록일 뿐 결과를 바꾸지 않는다. 배포 중의 짧은 끊김은 이미 지나간 일이라 사람을 불러도 할 일이 없다.
 * 반환: { outcome: "ok" | "fail" | "warn", reason, failures, gaps }
 */
export async function runPostDeployCheck({
  origin, releaseSha, event, deadlineMs, settleMs = SETTLE_MS, sampleMs = SAMPLE_INTERVAL_MS,
  fetchImpl = fetch, compare, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = () => performance.now(), log = () => {},
}) {
  const { reflected, servedSha, gaps } = await watchRollout({ origin, releaseSha, deadlineMs, settleMs, sampleMs, fetchImpl, compare, sleep, now, log });
  if (!reflected) {
    return {
      outcome: judgeTimeout({ event }),
      reason: `마감(${Math.round(deadlineMs / 60_000)}분)까지 운영 서버가 이 릴리스로 바뀌지 않았다. 마지막 응답 커밋: ${servedSha ?? "없음"}. Argo auto-sync가 꺼졌거나 롤아웃이 멈췄는지 본다.`,
      failures: [],
      gaps,
    };
  }

  const results = [];
  for (const check of SMOKE_CHECKS) results.push(await probe(origin, check, fetchImpl));
  const verdict = judgeSmoke(results);
  for (const { check, attempts } of results) {
    log(`${check.label} ${check.path}: ${attempts.map((attempt) => `${attempt.status} ${Math.round(attempt.ms)}ms`).join(", ")}`);
  }
  const bodies = {};
  const seen = {};
  for (const source of HOST_SOURCES) {
    const read = await readBody(origin, source.path, fetchImpl);
    bodies[source.path] = read.body;
    seen[source.path] = read.seen;
  }
  const hosts = judgeHosts({ origin, bodies, seen });
  const failures = [...verdict.failures, ...hosts.failures];
  return failures.length === 0
    ? { outcome: "ok", reason: "반영 확인, 주요 화면·API가 예산 안에 응답하고 정본·사이트맵 주소가 공개 주소를 가리킨다.", failures: [], gaps }
    : {
      outcome: "fail",
      reason: `반영은 됐지만 주요 화면·API 응답이나 정본·사이트맵 주소가 기대와 다르다.${hosts.wrongHost ? " 다른 호스트를 가리키는 주소가 있으니 이 배포의 web 빌드 환경 변수 `NEXT_PUBLIC_APP_URL`(SITE_URL·metadataBase의 원천, 없으면 https://eatbid.net)을 본다." : ""}`,
      failures,
      gaps,
    };
}

function gh(args, { input } = {}) {
  const result = spawnSync("gh", args, { encoding: "utf8", input, shell: false, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  return { ok: result.status === 0, stdout: (result.stdout ?? "").trim(), stderr: (result.error?.message ?? result.stderr ?? "").trim() };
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
    log: (line) => process.stdout.write(`${line}\n`),
  });
  const summary = [
    `### 배포 후 확인: ${result.outcome}`, "", result.reason, ...result.failures.map((failure) => `- ${failure}`), "",
    "#### 반영되는 동안의 응답", "", ...result.gaps.map((line) => `- ${line}`), "",
  ].join("\n");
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
