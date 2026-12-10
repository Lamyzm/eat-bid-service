import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  emittedProblemCode,
  PROBLEM_FILTER_PATH,
  problemCodeFindings,
  readProblemTables,
} from "./server-boundaries/problem-codes.mjs";

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));
const tables = readProblemTables(readFileSync(path.join(repositoryRoot, PROBLEM_FILTER_PATH), "utf8"));
const header = 'import { BadRequestException, ConflictException, HttpException, NotFoundException as Missing } from "@nestjs/common";\n';

function findings(body) {
  return problemCodeFindings("apps/server/src/x.controller.ts", `${header}${body}`, tables);
}

test("필터 표를 실제 필터 파일에서 읽어 409는 CONFLICT, 표 밖 상태는 500 code로 판정한다", () => {
  assert.equal(emittedProblemCode(tables, 409, "NAME_TAKEN"), "CONFLICT");
  assert.equal(emittedProblemCode(tables, 418, null), tables.codeByStatus.get(500));
  assert.equal(emittedProblemCode(tables, 404, "AUCTION_NOT_FOUND"), "AUCTION_NOT_FOUND");
  assert.equal(emittedProblemCode(tables, 404, "ELIGIBILITY_AREA_NOT_FOUND"), "NOT_FOUND");
});

test("필터가 바꿔 버리는 code를 실은 예외는 problem-code-dropped로 거부한다", () => {
  const result = findings(
    'export const a = () => { throw new ConflictException({ code: "NAME_TAKEN" }); };\n'
    + 'export const b = () => { throw new Missing({ code: "ELIGIBILITY_AREA_NOT_FOUND" }); };\n'
    + 'export const c = () => { throw new HttpException({ code: "LIMIT" }, 409); };\n',
  );
  assert.deepEqual(result.map((item) => [item.rule, item.line]), [
    ["problem-code-dropped", 2],
    ["problem-code-dropped", 3],
    ["problem-code-dropped", 4],
  ]);
  assert.match(result[0].reason, /"NAME_TAKEN".*"CONFLICT"/u);
});

test("필터가 그대로 내보내는 code와 code 없는 예외는 통과한다", () => {
  const result = findings(
    'export const a = () => { throw new ConflictException({ code: "CONFLICT" }); };\n'
    + 'export const b = () => { throw new Missing({ code: "AUCTION_NOT_FOUND" }); };\n'
    + 'export const c = () => { throw new BadRequestException(); };\n'
    + 'export const d = () => { throw new ConflictException("문장"); };\n',
  );
  assert.deepEqual(result, []);
});

test("code나 상태를 literal로 적지 않으면 판정할 수 없어 거부한다", () => {
  const result = findings(
    'const code = "CONFLICT";\nexport const a = () => { throw new ConflictException({ code }); };\n'
    + 'export const b = (s: number) => { throw new HttpException({ code: "CONFLICT" }, s); };\n',
  );
  assert.deepEqual(result.map((item) => item.rule), ["problem-code-undecidable", "problem-code-undecidable"]);
});

test("Nest 예외를 상속한 class의 super 본문과 namespace import도 같은 규칙으로 본다", () => {
  const result = problemCodeFindings(
    "apps/server/src/z.ts",
    'import * as common from "@nestjs/common";\n'
    + 'export class Taken extends common.ConflictException { constructor() { super({ code: "NAME_TAKEN" }); } }\n'
    + 'export const a = () => { throw new common.ConflictException({ code: "LIMIT_REACHED" }); };\n'
    + 'export class Fine extends common.ConflictException { constructor() { super({ code: "CONFLICT" }); } }\n',
    tables,
  );
  assert.deepEqual(result.map((item) => [item.rule, item.line]), [
    ["problem-code-dropped", 2],
    ["problem-code-dropped", 3],
  ]);
});

test("본문을 변수로 넘기면 판정 불가, HttpStatus 이름과 undefined 본문은 판정한다", () => {
  const result = findings(
    'import { HttpStatus } from "@nestjs/common";\n'
    + 'export const a = (body: object) => { throw new ConflictException(body); };\n'
    + 'export const b = () => { throw new HttpException({ code: "CONFLICT" }, HttpStatus.CONFLICT); };\n'
    + 'export const c = () => { throw new HttpException({ code: "NAME_TAKEN" }, HttpStatus.CONFLICT); };\n'
    + 'export const d = (e: unknown) => { throw new ConflictException(undefined, { cause: e }); };\n',
  );
  assert.deepEqual(result.map((item) => [item.rule, item.line]), [
    ["problem-code-undecidable", 3],
    ["problem-code-dropped", 5],
  ]);
});

test("@nestjs/common에서 가져오지 않은 같은 이름 class는 판정하지 않는다", () => {
  const result = problemCodeFindings(
    "apps/server/src/y.ts",
    'class ConflictException extends Error { constructor(readonly body: unknown) { super(); } }\n'
    + 'export const a = () => { throw new ConflictException({ code: "NAME_TAKEN" }); };\n',
    tables,
  );
  assert.deepEqual(result, []);
});

test("필터 표를 읽지 못하면 빈 표로 넘어가지 않고 던진다", () => {
  assert.throws(() => readProblemTables("export const nothing = 1;\n"), /definitions·specificNotFound/u);
});
