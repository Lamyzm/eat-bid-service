/**
 * @module 책임: 직전 릴리스 이후 쌓인 마이그레이션 SQL을 PostgreSQL 파서(libpg_query)의 AST로 읽어, 기계가 자동 반영해도 되는
 * 추가만 하는 변경인지, 운영 시험이 필요한 변경인지를 결정적으로 판정하고, 시험이 필요한 이유마다 시험이 그 위험을 재는지
 * (잠금·훑기) 사람이 낼 것인지(지우기·이름·타입 바꾸기·행 고치기·권한 회수·판정 불가)를 표시한다.
 *
 * 왜 허용 목록인가: 잠금 재시도(ADR 0091) 뒤에 남는 위험은 두 가지다. 지운 것을 옛 server가 아직 쓰는 경우(expand–contract의
 * contract 단계)와, 잠금을 잡은 채 표 전체를 훑거나 다시 써서 앱을 몇 분씩 막는 경우다. 안전하다고 증명된 AST 모양만 통과시키고,
 * 모르는 문장·모르는 하위 명령은 전부 사람에게 넘긴다. 정규식으로 SQL을 읽으면 E'\'' 문자열이나 `$$`가 든 식별자가 문장 경계를
 * 속인다(2026-12-10 반증 리뷰). 그래서 운영과 같은 PostgreSQL 16 문법의 파서를 쓴다.
 * 표 크기는 운영 DB에서 읽지 않는다. 저장소만으로 같은 답을 내야 재실행해도 판정이 바뀌지 않는다.
 * 분류 기준은 strong_migrations "Checks"와 GitLab "Avoiding downtime in migrations"의 위험 연산 목록을 따른다.
 */
import { loadModule, parseSync } from "libpg-query";

import { FINDING_KIND } from "./migration-rehearsal.mjs";

/**
 * 표 전체를 훑거나 쓰는 연산을 자동 반영해도 되는 기존 표. 2026-12-10 운영 `pg_stat_user_tables` 실측에서 이 표들은 모두
 * 4만 행·5MB 아래였고, 그다음으로 큰 표(`mart.open_auction_snapshot`)부터는 5만7천 행·370MB 위로 크기가 크게 벌어진다.
 * `app`(사용자 작성 상태)·`monitoring`은 스키마 전체가 그 아래다. 목록에 없는 표는 크다고 보고 사람에게 넘긴다 —
 * 새로 커진 표를 놓치는 쪽보다 작은 표를 한 번 더 사람에게 보이는 쪽이 싸다. 이름은 파서가 낸 그대로(따옴표 없는 이름은 소문자)다.
 */
export const SMALL_SCHEMAS = new Set(["app", "monitoring"]);
export const SMALL_TABLES = new Set([
  "core.code_value",
  "core.organization",
  "core.organization_identifier",
  "core.source_supplier_account",
  "core.supplier_party",
  "ingest.publication",
  "ingest.run",
  "ingest.source_release",
  "ingest.source_release_dataset",
  "ingest.source_release_run",
  "mart.build",
]);

/** 시험이 재는 이유(`FINDING_KIND.lock`)를 표시한다. 표시 없는 이유(문자열)는 `human`이다 — 모르는 것을 시험으로 풀리는 쪽에 두지 않는다. */
const lockHeavy = (reason) => ({ reason, kind: FINDING_KIND.lock });

const kindOf = (node) => (node && typeof node === "object" ? Object.keys(node)[0] : undefined);
const bodyOf = (node) => node[kindOf(node)];
const relationName = (rangeVar) => `${rangeVar.schemaname ?? "public"}.${rangeVar.relname}`;
const isSmall = (table) => SMALL_SCHEMAS.has(table.split(".")[0]) || SMALL_TABLES.has(table);
const stringsOf = (list) => (list ?? []).map((item) => item.String?.sval ?? "?");

/** 지우는 객체의 이름(스키마.이름). 함수는 objname, 그 밖은 이름 목록이다. 이유 문구에만 쓴다. */
function objectName(object) {
  const parts = object.List?.items ?? object.ObjectWithArgs?.objname ?? (object.String ? [object] : []);
  return parts.length > 0 ? stringsOf(parts).join(".") : kindOf(object);
}

/** 표 전체를 다시 쓰지 않는 기본값: 상수(형 변환 포함)와 now()·CURRENT_TIMESTAMP 계열. 그 밖의 식은 휘발성일 수 있다. */
function isStableDefault(expr) {
  const kind = kindOf(expr);
  if (kind === "A_Const") return true;
  if (kind === "TypeCast") return isStableDefault(expr.TypeCast.arg);
  if (kind === "SQLValueFunction") return true;
  if (kind === "FuncCall") {
    const name = stringsOf(expr.FuncCall.funcname).join(".");
    return (name === "now" || name === "pg_catalog.now") && !(expr.FuncCall.args?.length);
  }
  return false;
}

const SERIAL_TYPES = new Set(["serial", "serial4", "bigserial", "serial8", "smallserial", "serial2"]);

/** 직전 릴리스까지의 마이그레이션에서 표마다 제약 이름의 종류와 만든 extension을 모은다. 교체·no-op 판정에 쓴다. */
function priorCatalog(priorStatements) {
  const constraints = new Map();
  const extensions = new Set();
  for (const node of priorStatements) {
    const kind = kindOf(node);
    const body = bodyOf(node);
    if (kind === "CreateStmt") {
      const table = relationName(body.relation);
      for (const element of body.tableElts ?? []) {
        if (element.Constraint?.conname) constraints.set(`${table}:${element.Constraint.conname}`, element.Constraint.contype);
      }
    } else if (kind === "AlterTableStmt") {
      const table = relationName(body.relation);
      for (const { AlterTableCmd: cmd } of body.cmds ?? []) {
        if (cmd?.subtype === "AT_AddConstraint" && cmd.def?.Constraint?.conname) {
          constraints.set(`${table}:${cmd.def.Constraint.conname}`, cmd.def.Constraint.contype);
        } else if (cmd?.subtype === "AT_DropConstraint") {
          constraints.delete(`${table}:${cmd.name}`);
        }
      }
    } else if (kind === "CreateExtensionStmt") {
      extensions.add(body.extname);
    }
  }
  return { constraints, extensions, functions: functionNames(priorStatements) };
}

/**
 * 이 묶음에서 지금 문장부터 다시 더하는 제약(표:이름 → 종류). 옛것과 같은 이름·같은 종류로 다시 더하면 교체다 — 옛 server는
 * 제약을 이름으로 부르므로(`on conflict on constraint …`) 이름과 종류가 같으면 계속 돈다. 종류가 바뀌면(PK → CHECK) 교체가 아니다.
 */
function laterConstraints(statements, fromIndex) {
  const constraints = new Map();
  for (const node of statements.slice(fromIndex)) {
    if (kindOf(node) !== "AlterTableStmt") continue;
    const table = relationName(node.AlterTableStmt.relation);
    for (const { AlterTableCmd: cmd } of node.AlterTableStmt.cmds ?? []) {
      const constraint = cmd?.subtype === "AT_AddConstraint" ? cmd.def?.Constraint : undefined;
      if (constraint?.conname) constraints.set(`${table}:${constraint.conname}`, constraint.contype);
    }
  }
  return constraints;
}

/** 열 하나를 기존 표에 더할 때의 판정. 표를 다시 쓰거나 훑거나 실패할 모양이면 이유를 낸다. */
function judgeAddColumn(table, column, large) {
  const typeName = stringsOf(column.typeName?.names).at(-1);
  if (SERIAL_TYPES.has(typeName)) return lockHeavy(`기존 표 ${table}에 serial 열을 더한다(표 다시 쓰기)`);
  const constraints = (column.constraints ?? []).map((item) => item.Constraint);
  const hasDefault = constraints.some((c) => c.contype === "CONSTR_DEFAULT");
  for (const constraint of constraints) {
    switch (constraint.contype) {
      case "CONSTR_DEFAULT":
        if (!isStableDefault(constraint.raw_expr)) return lockHeavy(`기존 표 ${table}에 휘발성일 수 있는 기본값 열을 더한다(표 다시 쓰기)`);
        break;
      case "CONSTR_NULL":
        break;
      case "CONSTR_NOTNULL":
        if (!hasDefault) return `기존 표 ${table}에 기본값 없는 not null 열을 더한다(행이 있으면 실패한다)`;
        break;
      case "CONSTR_IDENTITY":
      case "CONSTR_GENERATED":
        return lockHeavy(`기존 표 ${table}에 identity·generated 열을 더한다(표 다시 쓰기)`);
      case "CONSTR_CHECK":
      case "CONSTR_FOREIGN":
      case "CONSTR_UNIQUE":
      case "CONSTR_PRIMARY":
        if (large) return lockHeavy(`큰 표 ${table}에 제약 붙은 열을 더한다(잠금을 쥔 채 표 전체를 확인하거나 색인을 만든다)`);
        break;
      default:
        return `기존 표 ${table}에 판정할 수 없는 열 제약(${constraint.contype})을 더한다`;
    }
  }
  return null;
}

/** `ALTER TABLE` 하나를 하위 명령마다 판정한다. 모르는 하위 명령이 하나라도 있으면 사람에게 넘긴다. */
function judgeAlterTable(body, context, index) {
  if (body.objtype !== "OBJECT_TABLE") return [`표가 아닌 객체를 고친다(${body.objtype})`];
  const table = relationName(body.relation);
  if (context.fresh.has(table)) return [];
  const opaque = opaqueCalls(body, context);
  if (opaque.length > 0) return opaque.map((reason) => `기존 표 ${table}에서 ${reason}`);
  const large = !isSmall(table);
  const reasons = [];
  for (const { AlterTableCmd: cmd } of body.cmds ?? []) {
    switch (cmd?.subtype) {
      case "AT_AddColumn": {
        const reason = judgeAddColumn(table, cmd.def.ColumnDef, large);
        if (reason) reasons.push(reason);
        break;
      }
      case "AT_ColumnDefault":
      case "AT_DropNotNull":
        break;
      case "AT_SetNotNull":
        if (large) reasons.push(lockHeavy(`큰 표 ${table}에 not null을 건다(잠금을 쥔 채 표 전체를 훑는다)`));
        break;
      case "AT_AddConstraint": {
        const constraint = cmd.def.Constraint;
        const notValid = constraint.skip_validation && ["CONSTR_CHECK", "CONSTR_FOREIGN"].includes(constraint.contype);
        if (large && !notValid) reasons.push(lockHeavy(`큰 표 ${table}에 제약을 더한다(잠금을 쥔 채 표 전체를 확인한다. not valid로 더한 뒤 따로 validate)`));
        break;
      }
      case "AT_ValidateConstraint":
        if (large) reasons.push(lockHeavy(`큰 표 ${table}의 제약을 확인한다(트랜잭션이 끝날 때까지 표 전체를 훑는다)`));
        break;
      case "AT_DropConstraint": {
        const key = `${table}:${cmd.name}`;
        const before = context.prior.constraints.get(key);
        const replaced = before !== undefined && laterConstraints(context.statements, index).get(key) === before && cmd.behavior !== "DROP_CASCADE";
        if (!replaced) reasons.push(`기존 표 ${table}에서 제약 ${cmd.name}을 지운다(옛 server의 on conflict·무결성 가정이 깨질 수 있다)`);
        break;
      }
      case "AT_AttachPartition":
      case "AT_DetachPartition":
        reasons.push(`기존 표 ${table}에 파티션을 붙이거나 뗀다`);
        break;
      case "AT_DropColumn":
        reasons.push(`기존 표 ${table}에서 열 ${cmd.name}을 지운다(옛 server가 아직 읽는다)`);
        break;
      case "AT_AlterColumnType":
        reasons.push(`기존 표 ${table}의 열 ${cmd.name} 타입을 바꾼다(표 다시 쓰기)`);
        break;
      default:
        reasons.push(`기존 표 ${table}에 판정할 수 없는 하위 명령 ${cmd?.subtype}을 쓴다`);
    }
  }
  return reasons;
}

/**
 * view 하나를 지우고 이 묶음 뒤쪽에서 같은 이름으로 다시 만드는가. Drizzle은 view 정의를 바꿀 때 drop 뒤 create를 내며, 한
 * 트랜잭션이라 옛 server에게 view가 없는 순간은 보이지 않는다. 여러 객체를 한 번에 지우거나 cascade로 딸린 것까지 지우면 교체가 아니다.
 */
function isRecreatedView(body, context, index) {
  if (body.removeType !== "OBJECT_VIEW" || body.behavior === "DROP_CASCADE" || body.objects?.length !== 1) return false;
  const name = stringsOf(body.objects[0].List?.items);
  const target = (name.length === 1 ? ["public", ...name] : name).join(".");
  return context.statements
    .slice(index + 1)
    .some((node) => kindOf(node) === "ViewStmt" && relationName(node.ViewStmt.view) === target);
}

/** 원본 표를 모두 모은다. `INSERT … SELECT`가 큰 표를 읽는지 보려고 쓴다. */
function sourceRelations(node, found = []) {
  if (Array.isArray(node)) {
    for (const item of node) sourceRelations(item, found);
  } else if (node && typeof node === "object") {
    if (node.RangeVar) found.push(relationName(node.RangeVar));
    for (const value of Object.values(node)) sourceRelations(value, found);
  }
  return found;
}

/** 마이그레이션이 `CREATE FUNCTION`으로 만든 함수의 이름(스키마 없이). 부르는 곳에서 이름만 적어도 알아보려고 마지막 이름만 쓴다. */
function functionNames(statements) {
  return new Set(statements.filter((node) => kindOf(node) === "CreateFunctionStmt").map((node) => stringsOf(node.CreateFunctionStmt.funcname).at(-1)));
}

/** 이 노드 안 어딘가의 같은 종류 노드를 모은다. */
function nodesOf(node, kind, found = []) {
  if (Array.isArray(node)) {
    for (const item of node) nodesOf(item, kind, found);
  } else if (node && typeof node === "object") {
    if (node[kind]) found.push(node[kind]);
    for (const value of Object.values(node)) nodesOf(value, kind, found);
  }
  return found;
}

const WRITE_KINDS = ["InsertStmt", "UpdateStmt", "DeleteStmt", "MergeStmt"];

/**
 * 행 쓰기 문장 안에 숨은 위험. 겉이 행 넣기여도 `WITH d AS (DELETE …) INSERT …`는 기존 표를 지우고, 마이그레이션이 만든 함수나
 * pg_catalog 밖 함수를 부르면 그 본문이 무엇을 쓰는지 판정기가 읽지 못한다. 둘 다 되돌릴 수 없을 수 있어 사람에게 넘긴다.
 * `body`는 문장 노드의 안쪽이라 문장 자신은 세지 않는다.
 */
function hiddenWrites(body, context) {
  if (WRITE_KINDS.some((kind) => nodesOf(body, kind).length > 0)) return ["WITH 절이나 하위 질의에서 행을 넣거나 고치거나 지운다(되돌릴 수 없다)"];
  return opaqueCalls(body, context);
}

/**
 * 마이그레이션이 만든 함수나 pg_catalog 밖 함수를 부르는가. 기존 표에서는 열 기본값(표 다시 쓰기)·CHECK 확인·색인 식이 그 함수를
 * 행마다 부르므로, 함수 본문이 행을 지우면 되감기 시험이 재는 "시간"과 다른 위험이 된다. 본문은 판정기가 읽지 못해 사람에게 넘긴다.
 */
function opaqueCalls(body, context) {
  const called = nodesOf(body, "FuncCall").map((call) => stringsOf(call.funcname));
  const opaque = called.filter((names) => (names.length > 1 && names[0] !== "pg_catalog") || context.functions.has(names.at(-1)));
  return opaque.length > 0 ? [`판정기가 본문을 읽지 못하는 함수를 부른다(${[...new Set(opaque.map((names) => names.join(".")))].join(", ")})`] : [];
}

function judgeInsert(body, context) {
  const target = relationName(body.relation);
  const hidden = hiddenWrites(body, context);
  if (hidden.length > 0) return hidden;
  if (body.onConflictClause?.action === "ONCONFLICT_UPDATE" && !context.fresh.has(target)) {
    return [`기존 표 ${target}의 행을 고친다(on conflict do update, 되돌릴 수 없다)`];
  }
  // WITH 절의 이름(`WITH s AS (…) … FROM s`)은 표가 아니다. 그 안에서 읽는 표는 아래에서 따로 센다.
  const ctes = new Set(nodesOf(body, "CommonTableExpr").map((cte) => `public.${cte.ctename}`));
  const large = sourceRelations(body.selectStmt)
    .concat(sourceRelations(body.withClause))
    .filter((source) => !ctes.has(source) && !context.fresh.has(source) && !isSmall(source));
  if (large.length > 0) return [lockHeavy(`큰 표 ${[...new Set(large)].join(", ")}를 읽어 넣는다(backfill은 마이그레이션 밖에서 나눠 한다)`)];
  return [];
}

function judgeGrant(body) {
  if (!body.is_grant) return ["권한을 회수한다(옛 server와 새 server의 읽기·쓰기가 막힐 수 있다)"];
  if (body.grant_option) return ["grant option을 준다(권한 위임)"];
  return [];
}

/** 문장 하나의 이유 목록(문자열, 또는 `lockHeavy`로 표시한 이유). 비었으면 자동 반영해도 된다. 새로 만든 표는 `context.fresh`에 더한다. */
function judgeNode(node, context, index) {
  const kind = kindOf(node);
  const body = bodyOf(node);
  switch (kind) {
    case "CreateSchemaStmt":
    case "CreateEnumStmt":
    case "CompositeTypeStmt":
    case "CreateDomainStmt":
    case "CreateSeqStmt":
    case "CommentStmt":
      return [];
    case "CreateFunctionStmt":
      // 이미 있는 함수를 바꾸면 그 함수를 부르는 트리거·질의의 뜻이 옛 server 아래서 바뀐다.
      return body.replace ? [`함수를 바꾼다(${stringsOf(body.funcname).join(".")}, 기존 트리거·질의의 동작이 바뀔 수 있다)`] : [];
    case "CreateStmt": {
      const table = relationName(body.relation);
      if (body.partbound) return [`기존 표의 파티션을 만든다(${table})`];
      if (!body.if_not_exists) context.fresh.add(table);
      return [];
    }
    case "ViewStmt":
      // 새 view, 또는 열을 끝에만 더할 수 있는 create or replace(PostgreSQL이 강제한다)다.
      return [];
    case "IndexStmt": {
      const table = relationName(body.relation);
      if (body.concurrent) return ["create index concurrently는 트랜잭션 안에서 돌 수 없다"];
      if (context.fresh.has(table)) return [];
      const opaque = opaqueCalls(body, context);
      if (opaque.length > 0) return opaque.map((reason) => `기존 표 ${table}의 색인 식이 ${reason}`);
      if (isSmall(table)) return [];
      return [lockHeavy(`큰 표 ${table}에 색인을 만든다(만드는 동안 쓰기가 막힌다)`)];
    }
    case "CreateTrigStmt": {
      const table = relationName(body.relation);
      return context.fresh.has(table) ? [] : [`기존 표 ${table}에 트리거를 단다(옛 server의 쓰기 의미가 바뀐다)`];
    }
    case "AlterTableStmt":
      return judgeAlterTable(body, context, index);
    case "AlterEnumStmt":
      return body.oldVal ? ["enum 값 이름을 바꾼다(옛 server가 옛 값을 쓴다)"] : [];
    case "GrantStmt":
      return judgeGrant(body);
    case "AlterDefaultPrivilegesStmt":
      return judgeGrant(body.action.GrantStmt);
    case "CreateExtensionStmt":
      return body.if_not_exists && context.prior.extensions.has(body.extname)
        ? []
        : [`extension ${body.extname}을 새로 만든다(migrator 권한·운영 이미지에 있는지 사람이 본다)`];
    case "InsertStmt":
      return judgeInsert(body, context);
    case "UpdateStmt":
    case "DeleteStmt": {
      const target = relationName(body.relation);
      return context.fresh.has(target) ? hiddenWrites(body, context) : [`기존 표 ${target}의 행을 고치거나 지운다(되돌릴 수 없다)`];
    }
    case "DropStmt":
      if (isRecreatedView(body, context, index)) return [];
      return [`지운다(${body.removeType}: ${(body.objects ?? []).map(objectName).join(", ")})`];
    case "RenameStmt":
      return [`이름을 바꾼다(${body.renameType}, 옛 server가 옛 이름을 쓴다)`];
    case "TruncateStmt":
      return ["행을 모두 지운다(truncate)"];
    default:
      return [`판정할 수 없는 문장(${kind})`];
  }
}

/** SQL 하나를 문장 AST 목록으로 읽는다. 읽지 못하면 null이다. */
function parseStatements(sql) {
  try {
    return (parseSync(sql).stmts ?? []).map((entry) => entry.stmt);
  } catch {
    return null;
  }
}

/**
 * 대기 마이그레이션 묶음을 판정한다. `migrations`는 적용 순서대로 `{ path, sql }`이고, `priorSql`은 직전 릴리스까지 있던
 * 마이그레이션 SQL 목록(교체·no-op 판정용), `modifiedExisting`은 직전 릴리스에 이미 있던 `migration.sql` 중 바뀌거나 지워지거나
 * 옮겨진 경로, `unreadable`은 목록에는 있는데 내용을 읽지 못한 `migration.sql` 경로다.
 */
/**
 * 반환의 `findings`는 이유마다 그 이유를 낸 새 마이그레이션 경로(`path`)와 종류(`kind`, `FINDING_KIND`)를 붙인다. 경로가 null인
 * 이유(이미 릴리스된 마이그레이션 고치기·읽지 못함)는 운영 되감기 시험으로 풀 수 없다 — 시험한 SQL과 운영에 적용될 SQL이 같다는
 * 보장이 없다. 경로가 있고 종류가 `lock`인 이유만 저장소의 운영 시험 기록으로 풀린다(ADR 0130, `migration-proof.mjs`).
 */
export async function judgeMigrationSafety({ migrations, priorSql = [], modifiedExisting = [], unreadable = [] }) {
  await loadModule();
  const findings = [
    ...modifiedExisting.map((path) => ({ path: null, kind: FINDING_KIND.human, reason: `이미 릴리스된 마이그레이션을 고쳤다: ${path}` })),
    ...unreadable.map((path) => ({ path: null, kind: FINDING_KIND.human, reason: `마이그레이션 SQL을 읽지 못했다: ${path}` })),
  ];
  const prior = priorCatalog(priorSql.flatMap((sql) => parseStatements(sql) ?? []));
  const statements = [];
  for (const { path, sql } of migrations) {
    const parsed = parseStatements(sql);
    if (parsed === null) findings.push({ path, kind: FINDING_KIND.human, reason: `${path}: PostgreSQL 16 문법으로 읽지 못했다` });
    else statements.push(...parsed.map((node) => ({ path, node })));
  }
  const nodes = statements.map(({ node }) => node);
  const context = { fresh: new Set(), prior, statements: nodes, functions: new Set([...prior.functions, ...functionNames(nodes)]) };
  statements.forEach(({ path, node }, index) => {
    for (const found of judgeNode(node, context, index)) {
      const { reason, kind } = typeof found === "string" ? { reason: found, kind: FINDING_KIND.human } : found;
      findings.push({ path, kind, reason: `${path}: ${reason}` });
    }
  });
  return { safe: findings.length === 0, reasons: findings.map(({ reason }) => reason), findings };
}
