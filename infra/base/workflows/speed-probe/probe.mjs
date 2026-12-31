/**
 * @module 책임: 배포된 버전이 새것이면 점검 계정의 세션으로 화면을 열어 속도를 재고 결과 파일을 쓴다(ADR 0151). 버전과 세션과 표본은 클러스터 안의
 * 서버에서 받고, 화면은 고객과 같은 공개 주소로 연다. 느려졌는지는 `judge.mjs`가 정하고 알림은 dataplane의 감시가 보낸다.
 *
 * 로그와 결과 파일에는 화면 종류, 밀리초, 줄 수, API 경로의 꼴만 적는다. 공고·기관·업체 번호와 이름, 쿠키, 토큰은 어디에도 적지 않는다.
 */
import { readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { addRecheck, addRound, EMPTY_HISTORY, median, nextWork, roundTable } from "./judge.mjs";

/** 재는 화면이다. `{auctionId}`와 `{organizationId}`는 회차마다 같은 규칙으로 고른 표본으로 채운다. `tile`은 눌러 볼 펼침판 칸의 이름이다. */
export const SCREENS = [
  { screen: "home", label: "홈", path: "/home", tile: "results" },
  { screen: "results", label: "결과", path: "/results" },
  { screen: "work", label: "넣을 공고", path: "/work" },
  { screen: "auction", label: "공고 상세", path: "/auctions/{auctionId}" },
  { screen: "organization", label: "학교", path: "/organizations/{organizationId}" },
];

/** 첫 바퀴는 배포 직후라 서버 캐시가 비어 있다. 따로 적고 비교에서는 뺀다. */
const LAPS = 8;
const SETTLE_MILLISECONDS = 500;
/** 이 시간이 지나도 본문이 다 그려지지 않으면 이 시간이 걸린 것으로 적는다. */
const BODY_TIMEOUT_MILLISECONDS = 45_000;
const NAVIGATION_TIMEOUT_MILLISECONDS = 60_000;
/** 재는 동안 마감하는 공고는 화면이 바뀐다. */
const MINIMUM_REMAINING_MILLISECONDS = 60 * 60 * 1_000;
const BUILD_HEADER = "x-eatbid-build";
const BODY_SCRIPT = fileURLToPath(new URL("body-done.js", import.meta.url));

/** 새 버전을 처음 본 때는 옛 파드의 종료와 화면 서버의 교체가 남아 있을 수 있다. */
const ROLLOUT_SETTLE_MILLISECONDS = 120_000;

/** 번호가 든 조각을 지워 어느 API인지만 남긴다. */
export function pathShape(path) {
  return path
    .split("/")
    .map((segment) => (/^v\d+$/u.test(segment) || !/[\d%]/u.test(segment) ? segment : "{id}"))
    .join("/");
}

/**
 * 공고와 기관을 회차마다 같은 규칙으로 고른다. 목록은 마감이 가까운 순서라 받은 것 가운데 마감이 가장 많이 남은 공고와, 열린 공고가 가장 많은
 * 기관을 고른다. 하나로 고정하면 공고가 끝나 화면이 달라진다.
 */
export function pickSamples(auctions, nowMilliseconds) {
  const open = auctions.filter(
    ({ closesAt }) => closesAt !== null && Date.parse(closesAt) - nowMilliseconds > MINIMUM_REMAINING_MILLISECONDS,
  );
  const counts = new Map();
  for (const { organization } of open)
    if (organization !== null) counts.set(organization.organizationId, (counts.get(organization.organizationId) ?? 0) + 1);
  const [mostOpen] = [...counts].sort((left, right) => right[1] - left[1]);
  return { auctionId: open.at(-1)?.auctionAttemptId ?? null, organizationId: mostOpen?.[0] ?? null };
}

/** 고를 표본이 없는 화면은 이번 회차에 재지 않는다. */
export function pathsOf(screens, samples) {
  return screens
    .filter(({ path }) => !Object.entries(samples).some(([name, id]) => id === null && path.includes(`{${name}}`)))
    .map((screen) => ({ ...screen, path: screen.path.replace(/\{(\w+)\}/gu, (_, name) => samples[name]) }));
}

/** 바퀴마다 잰 값을 화면과 구분(`first`, `again`, `tile`)마다 하나로 모은다. */
export function collect(visits) {
  const groups = Map.groupBy(visits, ({ screen, kind }) => `${screen}:${kind}`);
  return [...groups.values()].map((group) => {
    const [warmup, ...samples] = group;
    const reads = Map.groupBy(
      samples.flatMap((sample) => sample.reads),
      ({ path }) => pathShape(path),
    );
    return {
      screen: warmup.screen,
      label: warmup.label,
      kind: warmup.kind,
      milliseconds: samples.map(({ bodyMilliseconds }) => bodyMilliseconds),
      warmupMilliseconds: warmup.bodyMilliseconds,
      rows: median(samples.map(({ rows }) => rows)),
      slowestReads: [...reads]
        .map(([path, all]) => ({ path, milliseconds: median(all.map(({ milliseconds }) => milliseconds)) }))
        .sort((left, right) => right.milliseconds - left.milliseconds)
        .slice(0, 3),
    };
  });
}

/** `Set-Cookie` 한 줄에서 브라우저에 넣을 이름과 값만 꺼낸다. 값은 이미 부호화된 글자라 그대로 옮긴다. */
export function cookieOf(line, origin) {
  const [pair] = line.split(";", 1);
  const separator = pair.indexOf("=");
  return { name: pair.slice(0, separator).trim(), value: pair.slice(separator + 1).trim(), url: origin, httpOnly: true, sameSite: "Lax" };
}

function readHistory(file) {
  // 처음 도는 회차에는 결과 파일이 없다. Argo는 없는 입력 파일의 자리를 빈 폴더로 만들어 두므로 파일일 때만 읽는다.
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return EMPTY_HISTORY;
  const history = JSON.parse(readFileSync(file, "utf8"));
  if (history.schemaVersion !== EMPTY_HISTORY.schemaVersion) throw new Error("결과 파일의 판이 이 스크립트와 다르다");
  return history;
}

async function servedBuild(server) {
  const response = await fetch(`${server}/health/live`, { signal: AbortSignal.timeout(10_000) });
  const build = response.headers.get(BUILD_HEADER);
  if (!response.ok || build === null) throw new Error(`서버의 버전을 읽지 못했다: ${response.status}`);
  return build;
}

/** 세션은 10분 뒤 끝난다. 바퀴마다 새로 받아 재는 도중에 끝나지 않게 한다. */
async function openSession({ server, web, token }) {
  const response = await fetch(`${server}/internal/speed-probe/session`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status !== 204) throw new Error(`점검 세션을 받지 못했다: ${response.status}`);
  return response.headers.getSetCookie().map((line) => cookieOf(line, web));
}

async function readSamples({ server }, cookies) {
  const response = await fetch(`${server}/api/v1/auctions?state=open&limit=200`, {
    headers: { cookie: cookies.map(({ name, value }) => `${name}=${value}`).join("; ") },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`표본으로 쓸 공고 목록을 읽지 못했다: ${response.status}`);
  return pickSamples((await response.json()).auctions, Date.now());
}

/** 화면 하나를 연다. 점검 세션이 거절되면 로그인 화면이 빠르게 열리므로, 재려던 화면인지 먼저 확인한다. */
async function visit(context, web, { label, path }) {
  const page = await context.newPage();
  await page.goto(`${web}${path}`, { waitUntil: "load", timeout: NAVIGATION_TIMEOUT_MILLISECONDS });
  await page.waitForLoadState("networkidle", { timeout: BODY_TIMEOUT_MILLISECONDS }).catch(() => undefined);
  if (new URL(page.url()).pathname !== path) throw new Error(`${label}: 다른 화면으로 옮겨졌다`);
  const isDrawn = await page
    .waitForFunction(
      () => document.querySelector("[data-page-frame]") && !document.querySelector('[data-page-frame] [data-slot="skeleton"]'),
      undefined,
      { timeout: BODY_TIMEOUT_MILLISECONDS },
    )
    .then(() => true, () => false);
  const body = await page.evaluate(() => window.eatbidSpeed.readBody());
  return { page, body: isDrawn ? body : { ...body, bodyMilliseconds: BODY_TIMEOUT_MILLISECONDS } };
}

/** 한 화면의 한 바퀴다. 새 브라우저로 처음 열고, 칸을 눌러 보고, 같은 브라우저로 다시 연다. */
async function measureScreen(browser, { web }, cookies, screen) {
  const context = await browser.newContext({ locale: "ko-KR", timezoneId: "Asia/Seoul", viewport: { width: 1440, height: 900 } });
  try {
    await context.addCookies(cookies);
    await context.addInitScript({ path: BODY_SCRIPT });
    const row = (kind, { bodyMilliseconds, rows, reads }) => ({ screen: screen.screen, label: screen.label, kind, bodyMilliseconds, rows, reads });
    const first = await visit(context, web, screen);
    const visits = [row("first", first.body)];
    if (screen.tile !== undefined) {
      const opened = await first.page.evaluate((options) => window.eatbidSpeed.openTile(options), {
        tile: screen.tile,
        settleMilliseconds: SETTLE_MILLISECONDS,
        timeoutMilliseconds: BODY_TIMEOUT_MILLISECONDS,
      });
      if (opened === null) console.log(`${screen.label}: 펼칠 수 있는 칸이 없어 칸 펼치기는 재지 않는다`);
      else visits.push(row("tile", opened));
    }
    await first.page.close();
    visits.push(row("again", (await visit(context, web, screen)).body));
    return visits;
  } finally {
    await context.close();
  }
}

/** 화면을 한 바퀴씩 돌아가며 연다. 한 화면을 잇달아 열면 그 순간의 부하가 그 화면에만 몰린다. */
async function measure(settings, screens) {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch();
  const visits = [];
  try {
    let paths = null;
    for (let lap = 0; lap < settings.laps; lap += 1) {
      const cookies = await openSession(settings);
      paths ??= pathsOf(screens, await readSamples(settings, cookies));
      for (const screen of paths) visits.push(...(await measureScreen(browser, settings, cookies, screen)));
    }
  } finally {
    await browser.close();
  }
  return collect(visits);
}

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name}이 없다`);
  return value;
}

async function main([command, historyFile, resultFile]) {
  const server = required("SPEED_PROBE_SERVER_ORIGIN");
  const history = readHistory(historyFile);
  const build = await servedBuild(server);
  const work = nextWork(history, build);
  // Playwright를 내려받기 전에 할 일이 있는지만 묻는다. 대부분의 회차는 여기서 끝난다.
  if (command === "next") return console.log(work.kind);
  if (work.kind === "none") return undefined;

  const settings = {
    server,
    web: required("SPEED_PROBE_WEB_ORIGIN"),
    token: required("EATBID_SPEED_PROBE_TOKEN"),
    laps: LAPS,
  };
  if (work.kind === "measure") await sleep(ROLLOUT_SETTLE_MILLISECONDS);
  const measures = await measure(
    settings,
    work.kind === "recheck" ? SCREENS.filter(({ screen }) => work.screens.includes(screen)) : SCREENS,
  );
  // 재는 동안 버전이 바뀌었으면 두 버전이 섞인 값이라 버린다. 다음 회차가 새 버전을 처음부터 잰다.
  if ((await servedBuild(server)) !== build) return console.log("재는 동안 버전이 바뀌어 이번 값을 버린다");
  const next =
    work.kind === "recheck"
      ? addRecheck(history, measures)
      : addRound(history, { build, measuredAt: new Date().toISOString(), measures });
  writeFileSync(resultFile, `${JSON.stringify(next, null, 2)}\n`);
  console.log(roundTable(next));
  return console.log(JSON.stringify({ event: "speed_probe_round", ...next.rounds.at(-1) }));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
