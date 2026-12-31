/** @module 책임: 로그 저장소가 센 operation별 요청 수와 백분위를 기준 선언에 잇고, 목표·직전 버전과 견줘 사람이 읽는 표와 에이전트가 읽는 JSON 행으로 만든다. */

/** 표본이 이보다 적으면 nearest-rank p95가 가장 느린 요청 하나와 같다. 그 값으로는 목표를 넘었는지 판정하지 않는다. */
export const MIN_SAMPLES = 20;
const HEALTH_PREFIX = "/health/";

/** contracts의 `{auctionId}`와 서버 기록의 `:auctionId`는 같은 자리다. 서버 기록의 꼴로 맞춘다. */
export const routeKey = (method, path) => `${method.toUpperCase()} ${path.replace(/\{(\w+)\}/gu, ":$1")}`;

/** `/openobserve sql`이 찍는 표를 행 객체로 읽는다. 칸은 JSON 값이고, 행이 없으면 표 대신 `total: 0` 줄만 나온다. */
export function parseSqlTable(output) {
  const lines = output.split(/\r?\n/u).filter((line) => line.startsWith("|"));
  if (lines.length === 0) {
    if (/^total: 0,/mu.test(output)) return [];
    throw new Error("로그 저장소의 응답에서 표를 찾지 못했습니다");
  }
  const cells = (line) => line.slice(1, line.lastIndexOf("|")).split("|").map((cell) => cell.trim());
  const header = cells(lines[0]);
  return lines.slice(1).map((line) => {
    const values = cells(line);
    if (values.length !== header.length) throw new Error("로그 저장소의 응답 표가 깨졌습니다");
    return Object.fromEntries(header.map((name, index) => [name, values[index] === "" ? null : JSON.parse(values[index])]));
  });
}

/**
 * 비교할 두 버전을 고른다. `builds`는 처음 기록된 시각의 내림차순이다.
 * @param {string | undefined} wanted 비우면 가장 최근 버전, `all`이면 기간 전체를 하나로, 아니면 sha 앞자리(쉼표로 둘이면 뒤가 비교 대상)
 */
export function chooseBuilds(builds, wanted) {
  if (wanted === "all") return { current: "all", previous: null };
  const find = (prefix) => {
    const found = builds.filter((sha) => sha.startsWith(prefix));
    if (prefix === "" || found.length !== 1) throw new Error(`기간 안에서 버전 ${prefix || "(빈 값)"}을 하나로 찾지 못했습니다(${found.length}개)`);
    return found[0];
  };
  if (wanted === undefined) return { current: builds[0] ?? null, previous: builds[1] ?? null };
  const [first, second] = wanted.split(",");
  const current = find(first);
  return { current, previous: second === undefined ? (builds[builds.indexOf(current) + 1] ?? null) : find(second) };
}

const stats = (row) => ({ requests: row.n, p50Ms: row.p50, p95Ms: row.p95, maxSql: row.maxsql ?? null, serverErrors: row.errors });

function verdictOf(current, targetMs) {
  if (targetMs === null) return "no_target";
  if (current.requests < MIN_SAMPLES) return "too_few";
  return current.p95Ms > targetMs ? "over" : "within";
}

/**
 * @param {readonly object[]} rows 로그 저장소가 센 (method, route, build)마다 한 행
 * @param {readonly {operationId: string, method: string, path: string, tier: string, targetMs: number}[]} operations
 */
export function buildSpeedReport(rows, operations, { current, previous }) {
  const byRoute = new Map(operations.map((operation) => [routeKey(operation.method, operation.path), operation]));
  const before = new Map(rows.filter((row) => row.build === previous).map((row) => [routeKey(row.method, row.route), stats(row)]));
  const report = { operations: [], unknownRoutes: [], health: [] };
  for (const row of rows.filter((item) => item.build === current)) {
    const route = routeKey(row.method, row.route);
    const operation = byRoute.get(route);
    const now = stats(row);
    const past = before.get(route) ?? null;
    const comparable = past !== null && past.requests >= MIN_SAMPLES && now.requests >= MIN_SAMPLES;
    const entry = {
      operationId: operation?.operationId ?? null,
      route,
      tier: operation?.tier ?? null,
      targetP95Ms: operation?.targetMs ?? null,
      ...now,
      verdict: verdictOf(now, operation?.targetMs ?? null),
      previous: past,
      // 한쪽이라도 표본이 모자라면 차이를 내지 않는다. 요청 하나의 흔들림이 버전의 차이로 읽히기 때문이다.
      p95ChangeMs: comparable ? now.p95Ms - past.p95Ms : null,
    };
    if (row.route.startsWith(HEALTH_PREFIX)) report.health.push(entry);
    else (operation ? report.operations : report.unknownRoutes).push(entry);
  }
  // 판정할 수 있는 것을 앞에 두고 그 안에서 느린 순이다. 한두 번 불린 요청이 맨 위를 차지하면 볼 것이 가려진다.
  const slowFirst = (a, b) => Number(a.requests < MIN_SAMPLES) - Number(b.requests < MIN_SAMPLES) || b.p95Ms - a.p95Ms || a.route.localeCompare(b.route);
  for (const list of Object.values(report)) list.sort(slowFirst);
  return report;
}

const width = (text) => [...text].reduce((sum, char) => sum + (/[\u1100-\u115f\u3000-\u303f\uac00-\ud7a3\uff00-\uff60]/u.test(char) ? 2 : 1), 0);

function renderTable(header, body) {
  const widths = header.map((name, column) => Math.max(width(name), ...body.map((row) => width(row[column]))));
  // 첫 칸은 이름이라 왼쪽, 나머지는 숫자라 오른쪽에 맞춘다.
  const line = (row) => row.map((cell, column) => {
    const space = " ".repeat(widths[column] - width(cell));
    return column === 0 ? cell + space : space + cell;
  }).join("  ").trimEnd();
  return [header, ...body].map(line).join("\n");
}

const VERDICTS = { over: "넘음", within: "안", too_few: "표본 부족", no_target: "-" };
const signed = (value) => (value > 0 ? `+${value}` : String(value));

function renderEntries(entries) {
  return renderTable(
    ["operation", "요청", "p50", "p95", "목표", "판정", "직전 요청", "직전 p50", "직전 p95", "p95 차이", "SQL", "5xx"],
    entries.map((entry) => [
      entry.operationId ?? entry.route,
      String(entry.requests),
      String(entry.p50Ms),
      String(entry.p95Ms),
      String(entry.targetP95Ms ?? "-"),
      VERDICTS[entry.verdict],
      String(entry.previous?.requests ?? "-"),
      String(entry.previous?.p50Ms ?? "-"),
      String(entry.previous?.p95Ms ?? "-"),
      entry.p95ChangeMs === null ? "-" : signed(entry.p95ChangeMs),
      String(entry.maxSql ?? "-"),
      String(entry.serverErrors),
    ]),
  );
}

const shortSha = (sha) => (sha === "all" ? "기간 전체" : (sha?.slice(0, 9) ?? "없음"));

/** `over`는 목표를 넘은 것만, `limit`은 앞에서 몇 개만 남긴다. 이름을 찾지 못한 경로와 건강 검사는 늘 따로 적는다. */
export function selectOperations(report, { over = false, limit } = {}) {
  const operations = over ? report.operations.filter((entry) => entry.verdict === "over") : report.operations;
  return { ...report, operations: limit === undefined ? operations : operations.slice(0, limit) };
}

export function renderSpeedReport(report, { current, previous, since }) {
  const lines = [
    `eatbid 운영 API 속도 (최근 ${since}, ms) 버전 ${shortSha(current)}, 직전 ${shortSha(previous)}`,
    "",
    report.operations.length === 0 ? "해당하는 operation 요청이 없습니다." : renderEntries(report.operations),
  ];
  if (report.unknownRoutes.length > 0) lines.push("", "contracts에서 이름을 찾지 못한 경로", renderEntries(report.unknownRoutes));
  if (report.health.length > 0) lines.push("", "건강 검사(사용자 요청 아님)", renderEntries(report.health));
  lines.push("", `요청이 ${MIN_SAMPLES}개보다 적으면 판정과 차이를 내지 않습니다. 시간은 서버 안에서 걸린 시간입니다.`);
  return `${lines.join("\n")}\n`;
}
