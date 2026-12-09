/**
 * @module 책임: 기준 commit의 OpenAPI 문서와 지금 문서를 비교해, 이미 있던 operation의 성공 응답 object에서 배포 중 옛 web·옛 server
 * 어느 한쪽이 응답을 통째로 거부하게 만드는 key 변경(필수 key 추가·선택→필수·필수 key 삭제)을 찾는다.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHANGED_BASE_ENV, resolveChangedBase } from "../git/changed-paths.mjs";

export const OPENAPI_PATH = "apps/server/openapi/openapi.json";
const METHODS = ["get", "put", "post", "delete", "patch"];
const RULE_DOC = "docs/architecture/time-and-value-contracts.md §7 '응답 key 호환'";

/**
 * `$ref`·원소 하나짜리 `allOf`(OpenAPI 3.0의 nullable ref 표현)를 벗겨 실제 schema를 얻는다. 원소가 여럿인 `allOf`는
 * 지금 생성기가 만들지 않으므로 그대로 둔다 — 비교하지 못한 자리를 맞다고 말하지 않으려면 여기서 넓히지 않는다.
 */
function resolve(document, schema, seen = new Set()) {
  let current = schema;
  while (current && typeof current === "object") {
    if (typeof current.$ref === "string") {
      if (seen.has(current.$ref)) return { schema: current, ref: current.$ref };
      seen.add(current.$ref);
      const name = current.$ref.replace(/^#\/components\/schemas\//, "");
      current = document.components?.schemas?.[name];
      continue;
    }
    if (Array.isArray(current.allOf) && current.allOf.length === 1 && !current.properties) {
      current = current.allOf[0];
      continue;
    }
    break;
  }
  return { schema: current, ref: [...seen].at(-1) };
}

/** union 갈래의 짝을 찾는 열쇠다. 값이 하나뿐인 enum 속성(`state: "active"`)이 판별자이고, 없으면 순서로 맞춘다. */
function branchKey(document, branch, index) {
  const { schema } = resolve(document, branch);
  const discriminators = Object.entries(schema?.properties ?? {})
    .map(([name, property]) => [name, resolve(document, property).schema])
    .filter(([, property]) => Array.isArray(property?.enum) && property.enum.length === 1)
    .map(([name, property]) => `${name}=${property.enum[0]}`)
    .sort();
  return discriminators.length ? discriminators.join(",") : `#${index}`;
}

function compareSchemas(context, baseSchema, headSchema, location) {
  const base = resolve(context.base, baseSchema);
  const head = resolve(context.head, headSchema);
  if (!base.schema || !head.schema) return;
  // 같은 component 짝은 한 번만 본다. 여러 operation이 공유하는 component의 finding이 operation 수만큼 불어나지 않게 하고 순환 ref를 끊는다.
  const pairKey = base.ref && head.ref ? `${base.ref}\0${head.ref}` : undefined;
  if (pairKey) {
    if (context.visited.has(pairKey)) return;
    context.visited.add(pairKey);
  }
  const where = head.ref ? head.ref.replace(/^#\/components\/schemas\//, "") : location;

  for (const keyword of ["oneOf", "anyOf"]) {
    const baseBranches = base.schema[keyword];
    const headBranches = head.schema[keyword];
    if (!Array.isArray(baseBranches) || !Array.isArray(headBranches)) continue;
    const byKey = new Map(baseBranches.map((branch, index) => [branchKey(context.base, branch, index), branch]));
    headBranches.forEach((branch, index) => {
      const key = branchKey(context.head, branch, index);
      if (byKey.has(key)) compareSchemas(context, byKey.get(key), branch, `${where}[${key}]`);
    });
  }

  if (base.schema.items && head.schema.items) compareSchemas(context, base.schema.items, head.schema.items, `${where}[]`);

  const baseProperties = base.schema.properties;
  const headProperties = head.schema.properties;
  if (!baseProperties || !headProperties) return;
  const baseRequired = new Set(base.schema.required ?? []);
  const headRequired = new Set(head.schema.required ?? []);
  const report = (key, reason) => context.findings.push({ location: `${where}.${key}`, operations: new Set([context.operation]), reason });

  for (const key of Object.keys(headProperties)) {
    if (!(key in baseProperties)) {
      if (headRequired.has(key)) {
        report(key, "이미 있던 응답에 필수 key를 더했습니다. 배포 중 옛 web은 모르는 key로, 새 web은 옛 server 응답의 빠진 key로 응답을 거부합니다. 새 key는 선택(optional)으로 두고 opt-in query(`include=`)를 보낸 요청에만 싣습니다.");
      }
      continue;
    }
    if (!baseRequired.has(key) && headRequired.has(key)) {
      report(key, "선택이던 key를 필수로 바꿨습니다. 배포 중 새 web이 그 key를 빼고 보내는 옛 server 응답을 거부합니다. 선택으로 남기십시오.");
    }
    compareSchemas(context, baseProperties[key], headProperties[key], `${where}.${key}`);
  }
  if (head.schema.additionalProperties === false) {
    for (const key of Object.keys(baseProperties)) {
      if (!(key in headProperties) && baseRequired.has(key)) {
        report(key, "필수이던 key를 지웠습니다. 배포 중 옛 server가 계속 보내는 그 key를 새 web의 strict schema가 거부합니다. 먼저 선택으로 바꾸고 보내지 않게 배포한 뒤 다음 변경에서 지우십시오.");
      }
    }
  }
}

function successSchemas(document, operation) {
  return Object.entries(operation?.responses ?? {})
    .filter(([status]) => /^2\d\d$/.test(status))
    .map(([status, response]) => [status, response?.content?.["application/json"]?.schema])
    .filter(([, schema]) => schema);
}

/** 두 OpenAPI 문서에 모두 있는 operation의 같은 2xx 응답끼리만 비교한다. 새 operation·새 status는 옛 web이 부르지 않으므로 대상이 아니다. */
export function responseCompatibilityFindings(baseDocument, headDocument) {
  const context = { base: baseDocument, head: headDocument, findings: [], visited: new Set(), operation: "" };
  for (const [route, headPath] of Object.entries(headDocument.paths ?? {})) {
    const basePath = baseDocument.paths?.[route];
    if (!basePath) continue;
    for (const method of METHODS) {
      if (!basePath[method] || !headPath[method]) continue;
      const baseResponses = new Map(successSchemas(baseDocument, basePath[method]));
      for (const [status, headSchema] of successSchemas(headDocument, headPath[method])) {
        if (!baseResponses.has(status)) continue;
        context.operation = `${method.toUpperCase()} ${route} ${status}`;
        compareSchemas(context, baseResponses.get(status), headSchema, context.operation);
      }
    }
  }
  const merged = new Map();
  for (const finding of context.findings) {
    const key = `${finding.location}\0${finding.reason}`;
    if (merged.has(key)) for (const operation of finding.operations) merged.get(key).operations.add(operation);
    else merged.set(key, finding);
  }
  return [...merged.values()].map((finding) => ({ ...finding, operations: [...finding.operations].sort() }));
}

/**
 * 기준 환경 값은 두 꼴로 온다. `--base origin/main`은 ref를 그대로, `--changed` 드라이버는 사람이 읽을 `main@05b99ae`를 넘긴다.
 * 뒤의 꼴을 ref로 해석하면 실패하므로 commit 조각만 꺼낸다.
 */
export function baseRefFromEnvironment(value) {
  if (!value) return undefined;
  return value.match(/@([0-9a-f]{7,40})$/)?.[1] ?? value;
}

function readBaseDocument(repoRoot, commit) {
  try {
    return JSON.parse(
      execFileSync("git", ["show", `${commit}:${OPENAPI_PATH}`], {
        cwd: repoRoot,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      }),
    );
  } catch {
    return undefined;
  }
}

function main() {
  const repoRoot = process.env.RESPONSE_COMPATIBILITY_ROOT
    ? path.resolve(process.env.RESPONSE_COMPATIBILITY_ROOT)
    : fileURLToPath(new URL("../../", import.meta.url));
  const headFile = path.join(repoRoot, OPENAPI_PATH);
  if (!existsSync(headFile)) throw new Error(`${OPENAPI_PATH}가 없습니다.`);
  const base = resolveChangedBase({ repoRoot, base: baseRefFromEnvironment(process.env[CHANGED_BASE_ENV]) });
  if (base.kind === "unresolved") {
    console.warn(`경고: ${base.reason} 응답 key 호환을 판정하지 않았습니다. --base <ref>로 기준을 지정하십시오.`);
    return;
  }
  const baseDocument = readBaseDocument(repoRoot, base.commit);
  if (!baseDocument) {
    console.log(`기준 ${base.commit.slice(0, 7)}에 ${OPENAPI_PATH}가 없어 비교할 응답이 없습니다.`);
    return;
  }
  const findings = responseCompatibilityFindings(baseDocument, JSON.parse(readFileSync(headFile, "utf8")));
  if (findings.length) {
    console.error(`응답 key 호환 검사 실패(기준 ${base.ref}@${base.commit.slice(0, 7)}, 규칙: ${RULE_DOC}):`);
    for (const finding of findings) console.error(`- ${finding.location} (${finding.operations.join(", ")}): ${finding.reason}`);
    process.exitCode = 1;
    return;
  }
  console.log(`응답 key 호환 검사 통과. 기준 ${base.ref}@${base.commit.slice(0, 7)}과 공통인 operation의 성공 응답을 비교했습니다.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
