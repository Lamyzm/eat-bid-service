import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { OPENAPI_PATH, baseRefFromEnvironment, responseCompatibilityFindings } from "./check-response-compatibility.mjs";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const current = () => JSON.parse(readFileSync(new URL(OPENAPI_PATH, `file:///${repoRoot.replaceAll("\\", "/")}`), "utf8"));

function documentWith(sessionActive, extraPaths = {}) {
  return {
    paths: {
      "/api/v1/session": {
        get: { responses: { 200: { content: { "application/json": { schema: { $ref: "#/components/schemas/Session" } } } } } },
      },
      ...extraPaths,
    },
    components: {
      schemas: {
        Session: {
          oneOf: [
            { additionalProperties: false, properties: { state: { enum: ["unauthenticated"], type: "string" } }, required: ["state"], type: "object" },
            { additionalProperties: false, type: "object", ...sessionActive },
          ],
        },
        Label: { additionalProperties: false, properties: { name: { type: "string" } }, required: ["name"], type: "object" },
      },
    },
  };
}

const active = (properties, required) => ({
  properties: { state: { enum: ["active"], type: "string" }, ...properties },
  required: ["state", ...required],
});

test("이미 있던 응답 union 갈래에 필수 key를 더하면 잡고, 선택 key 추가는 통과시킨다", () => {
  const base = documentWith(active({ account: { $ref: "#/components/schemas/Label" } }, ["account"]));
  const requiredAdded = documentWith(active({ account: { $ref: "#/components/schemas/Label" }, operator: { type: "boolean" } }, ["account", "operator"]));
  const optionalAdded = documentWith(active({ account: { $ref: "#/components/schemas/Label" }, operator: { type: "boolean" } }, ["account"]));

  const findings = responseCompatibilityFindings(base, requiredAdded);
  assert.deepEqual(
    findings.map((item) => [item.location, item.operations]),
    [["Session[state=active].operator", ["GET /api/v1/session 200"]]],
  );
  assert.deepEqual(responseCompatibilityFindings(base, optionalAdded), []);
});

test("중첩 component의 선택→필수 변경과 필수 key 삭제를 잡고, 선택 key 삭제는 통과시킨다", () => {
  const base = documentWith(active({ account: { $ref: "#/components/schemas/Label" }, note: { type: "string" } }, ["account"]));
  // 기준: name 필수·code 선택. 지금: name을 지우고 code를 필수로. 선택이던 note는 지운다.
  base.components.schemas.Label.properties.code = { type: "string" };
  const head = structuredClone(base);
  head.components.schemas.Label = { additionalProperties: false, properties: { code: { type: "string" } }, required: ["code"], type: "object" };
  delete head.components.schemas.Session.oneOf[1].properties.note;

  const findings = responseCompatibilityFindings(base, head);
  assert.deepEqual(findings.map((item) => item.location).sort(), ["Label.code", "Label.name"]);
});

test("새 operation과 기준에 없던 status는 비교하지 않는다", () => {
  const base = documentWith(active({}, []));
  const extra = {
    "/api/v1/new": {
      get: { responses: { 200: { content: { "application/json": { schema: { properties: { a: { type: "string" } }, required: ["a"], type: "object" } } } } } },
    },
  };
  assert.deepEqual(responseCompatibilityFindings(base, documentWith(active({}, []), extra)), []);
});

test("지금 커밋된 OpenAPI 문서는 자기 자신과 호환이고, 세션 active에 필수 key를 더하면 실제 문서에서도 잡는다", () => {
  const document = current();
  assert.deepEqual(responseCompatibilityFindings(document, current()), []);

  const head = current();
  const activeBranch = head.components.schemas.CurrentSessionV1Response.oneOf.find((branch) => branch.properties?.state?.enum?.[0] === "active");
  activeBranch.properties.seatCount = { type: "integer" };
  activeBranch.required.push("seatCount");
  const findings = responseCompatibilityFindings(document, head);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].location, "CurrentSessionV1Response[state=active].seatCount");
});

test("기준 환경 값은 명시 ref와 드라이버의 ref@commit 꼴을 모두 commit으로 해석한다", () => {
  assert.equal(baseRefFromEnvironment("origin/main"), "origin/main");
  assert.equal(baseRefFromEnvironment("main@05b99ae"), "05b99ae");
  assert.equal(baseRefFromEnvironment("origin/main@4e70d04"), "4e70d04");
  assert.equal(baseRefFromEnvironment(""), undefined);
  assert.equal(baseRefFromEnvironment(undefined), undefined);
});
