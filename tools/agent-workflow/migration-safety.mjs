/**
 * @module 책임: 직전 릴리스 이후 쌓인 마이그레이션 SQL을 문장 단위로 읽어 기계가 자동 반영해도 되는지(추가만 하는 변경)와
 * 사람이 운영 시험 뒤 반영해야 하는지(지우기·타입 바꾸기·기존 표 전체 훑기·대량 쓰기·판정 불가)를 결정적으로 가른다.
 *
 * 왜 허용 목록인가: 잠금 재시도(ADR 0091) 뒤에 남는 위험은 두 가지다. 하나는 지운 것을 옛 server가 아직 쓰는 경우이고
 * (expand–contract의 contract 단계), 다른 하나는 잠금을 잡은 채 표 전체를 훑거나 다시 써서 앱을 몇 분씩 막는 경우다.
 * 둘 다 문장 모양으로 알 수 있으므로, 안전하다고 증명된 모양만 통과시키고 나머지는 모르는 것까지 전부 사람에게 넘긴다.
 * 표 크기는 보지 않는다. 운영 DB를 읽지 않고 저장소만으로 같은 답을 내야 재실행해도 판정이 바뀌지 않는다.
 * 분류 기준은 strong_migrations "Checks"와 GitLab "Avoiding downtime in migrations"의 위험 연산 목록을 따른다.
 */

/** 주석을 지우고 따옴표·달러 인용 밖의 `;`로 문장을 나눈다. Drizzle의 `--> statement-breakpoint`도 주석으로 사라진다. */
export function splitStatements(sqlText) {
  const statements = [];
  let current = "";
  let index = 0;
  while (index < sqlText.length) {
    const rest = sqlText.slice(index);
    if (rest.startsWith("--")) {
      const end = sqlText.indexOf("\n", index);
      index = end === -1 ? sqlText.length : end + 1;
      current += " ";
      continue;
    }
    if (rest.startsWith("/*")) {
      const end = sqlText.indexOf("*/", index + 2);
      index = end === -1 ? sqlText.length : end + 2;
      current += " ";
      continue;
    }
    const dollar = /^\$[A-Za-z_]*\$/u.exec(rest);
    if (dollar) {
      const end = sqlText.indexOf(dollar[0], index + dollar[0].length);
      const stop = end === -1 ? sqlText.length : end + dollar[0].length;
      current += sqlText.slice(index, stop);
      index = stop;
      continue;
    }
    const char = sqlText[index];
    if (char === "'" || char === '"') {
      let stop = index + 1;
      while (stop < sqlText.length) {
        if (sqlText[stop] === char && sqlText[stop + 1] === char) stop += 2;
        else if (sqlText[stop] === char) break;
        else stop += 1;
      }
      current += sqlText.slice(index, stop + 1);
      index = stop + 1;
      continue;
    }
    if (char === ";") {
      if (current.trim()) statements.push(current.trim().replace(/\s+/gu, " "));
      current = "";
      index += 1;
      continue;
    }
    current += char;
    index += 1;
  }
  if (current.trim()) statements.push(current.trim().replace(/\s+/gu, " "));
  return statements;
}

const NAME = String.raw`((?:"[^"]+"|[A-Za-z_][\w$]*)(?:\.(?:"[^"]+"|[A-Za-z_][\w$]*))?)`;

/** `"core"."x"`·`core.x`·`x`를 같은 이름으로 본다. 스키마가 없으면 이름만 남긴다. */
function tableName(raw) {
  return raw.replaceAll('"', "").toLowerCase();
}

function matchName(statement, pattern) {
  const match = new RegExp(pattern, "iu").exec(statement);
  return match ? tableName(match[1]) : null;
}

/** 이번 묶음에서 새로 만든 표. 비어 있는 표라 훑기·쓰기·제약 추가가 앱을 막지 않는다. */
export function createdTables(statements) {
  const names = new Set();
  for (const statement of statements) {
    const name = matchName(statement, String.raw`^create\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?${NAME}`);
    if (name) names.add(name);
  }
  return names;
}

/** 스키마를 뗀 끝 이름. `drop index "mart"."x"`와 `create index "x" on …`을 같은 색인으로 보려고 쓴다. */
function lastName(qualified) {
  return qualified.split(".").at(-1);
}

/**
 * 이번 묶음이 다시 만드는 객체. 지웠다가 같은 이름으로 다시 만드는 것은 교체라 옛 server가 잃는 것이 없다
 * (Drizzle은 CHECK 제약·view를 바꿀 때 drop 뒤 add를 낸다). 제약은 표까지 같아야 같은 것으로 본다.
 */
export function recreatedObjects(statements) {
  const objects = new Set();
  for (const statement of statements) {
    // Drizzle은 `drop constraint x, add constraint x check (…)`처럼 한 문장에 둘을 붙이기도 한다.
    const table = matchName(statement, String.raw`^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${NAME}`);
    if (table !== null) {
      for (const added of statement.matchAll(new RegExp(String.raw`\badd\s+constraint\s+${NAME}`, "giu"))) {
        objects.add(`constraint:${table}:${tableName(added[1])}`);
      }
    }
    const created = new RegExp(String.raw`^create\s+(?:or\s+replace\s+)?(?:unique\s+)?(view|index|trigger|function)\s+(?:if\s+not\s+exists\s+)?${NAME}`, "iu").exec(statement);
    if (created) objects.add(`${created[1].toLowerCase()}:${lastName(tableName(created[2]))}`);
  }
  return objects;
}

/**
 * 표 전체를 훑거나 쓰는 연산을 자동 반영해도 되는 기존 표. 2026-12-10 운영 `pg_stat_user_tables` 실측에서 이 표들은 모두
 * 4만 행·5MB 아래였고, 그다음으로 큰 표(`mart.open_auction_snapshot`)부터는 5만7천 행·370MB 위로 크기가 크게 벌어진다.
 * `app`(사용자 작성 상태)·`monitoring`은 스키마 전체가 그 아래다. 목록에 없는 표는 크다고 보고 사람에게 넘긴다 —
 * 새로 커진 표를 놓치는 쪽보다 작은 표를 한 번 더 사람에게 보이는 쪽이 싸다.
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

function isSmall(table) {
  return SMALL_SCHEMAS.has(table.split(".")[0]) || SMALL_TABLES.has(table);
}

const SAFE_CREATE = /^create\s+(?:schema|(?:unlogged\s+)?table|type|sequence|(?:or\s+replace\s+)?(?:view|function|procedure|trigger)|trigger|extension\s+if\s+not\s+exists)\b/iu;
const SAFE_OTHER = /^(?:grant|revoke|comment\s+on|alter\s+(?:default\s+privileges|function|sequence|type\s+\S+\s+add\s+value))\b/iu;
// 표 전체를 다시 쓰지 않는 기본값: 상수, 문자열, now() 계열. 그 밖의 함수 호출(gen_random_uuid 등)은 휘발성일 수 있어 다시 쓴다.
const STABLE_DEFAULT = /\bdefault\s+(?:'[^']*'(?:::[\w\s"]+)?|-?\d+(?:\.\d+)?|true|false|null|now\(\)|current_timestamp|current_date)(?:\s|$|,)/iu;

/** `alter table` 한 문장의 하위 명령을 판정한다. 새 표면 무엇이든 안전하다. */
function judgeAlterTable(statement, context) {
  const target = matchName(statement, String.raw`^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${NAME}`);
  if (target === null) return `판정할 수 없는 alter table: ${statement.slice(0, 80)}`;
  if (context.fresh.has(target)) return null;
  const body = statement.toLowerCase();
  if (/\bdrop\s+column\b/u.test(body)) return `기존 표 ${target}에서 열을 지운다(옛 server가 아직 읽는다)`;
  if (/\b(?:set\s+data\s+type|alter\s+column\s+\S+\s+type)\b/u.test(body)) return `기존 표 ${target}의 열 타입을 바꾼다(표 다시 쓰기)`;
  if (/\brename\b/u.test(body)) return `기존 표 ${target}의 이름을 바꾼다(옛 server가 옛 이름을 쓴다)`;
  if (/\b(?:attach|detach)\s+partition\b/u.test(body)) return `기존 표 ${target}의 파티션을 붙이거나 뗀다`;
  const dropped = new RegExp(String.raw`\bdrop\s+constraint\s+(?:if\s+exists\s+)?${NAME}`, "iu").exec(statement);
  if (dropped) {
    if (!context.recreated.has(`constraint:${target}:${tableName(dropped[1])}`)) {
      return `기존 표 ${target}에서 제약을 지운다(옛 server의 on conflict·무결성 가정이 깨질 수 있다)`;
    }
    // 교체다. 같은 문장에 붙은 add constraint의 훑기 판정은 아래에서 이어서 한다.
    if (!/\badd\b/u.test(body)) return null;
  }
  const large = !isSmall(target);
  if (/\bset\s+not\s+null\b/u.test(body)) {
    return large ? `큰 표 ${target}에 not null을 건다(잠금을 쥔 채 표 전체를 훑는다)` : null;
  }
  if (/\badd\s+constraint\b/u.test(body) || /\badd\s+(?:primary\s+key|unique|check|foreign\s+key|exclude)\b/u.test(body)) {
    if (/\b(?:foreign\s+key|check)\b/u.test(body) && /\bnot\s+valid\b/u.test(body)) return null;
    return large ? `큰 표 ${target}에 제약을 더한다(잠금을 쥔 채 표 전체를 확인한다. not valid로 더한 뒤 따로 validate)` : null;
  }
  if (/\badd\s+(?:column\s+)?/u.test(body)) {
    if (/\b(?:serial|bigserial|smallserial)\b|\bgenerated\s+always\s+as\s*\(.*\)\s*stored\b|\bas\s+identity\b/u.test(body)) {
      return `기존 표 ${target}에 다시 쓰기를 부르는 열을 더한다(serial·identity·stored generated)`;
    }
    if (/\bdefault\b/u.test(body) && !STABLE_DEFAULT.test(statement)) {
      return `기존 표 ${target}에 휘발성일 수 있는 기본값 열을 더한다(표 다시 쓰기)`;
    }
    return null;
  }
  if (/\b(?:alter\s+column\s+\S+\s+(?:set|drop)\s+default|alter\s+column\s+\S+\s+drop\s+not\s+null|enable|disable|owner\s+to|set\s+\(|reset\s+\()/u.test(body)) return null;
  return `판정할 수 없는 alter table: ${statement.slice(0, 80)}`;
}

/** 문장 하나를 판정한다. 안전하면 null, 아니면 사람이 읽을 이유. */
export function judgeStatement(statement, context) {
  const head = statement.toLowerCase();
  if (/^alter\s+table\b/u.test(head)) return judgeAlterTable(statement, context);
  if (/^create\s+(?:unique\s+)?index\b/u.test(head)) {
    const target = matchName(statement, String.raw`\bon\s+(?:only\s+)?${NAME}`);
    if (target !== null && context.fresh.has(target)) return null;
    if (/\bconcurrently\b/u.test(head)) return "create index concurrently는 트랜잭션 안에서 돌 수 없다";
    if (target !== null && isSmall(target)) return null;
    return `큰 표 ${target ?? "?"}에 색인을 만든다(만드는 동안 쓰기가 막힌다)`;
  }
  if (SAFE_CREATE.test(head) || SAFE_OTHER.test(head)) return null;
  const drop = new RegExp(String.raw`^drop\s+(view|index|trigger|function)\s+(?:if\s+exists\s+)?${NAME}`, "iu").exec(statement);
  if (drop && context.recreated.has(`${drop[1].toLowerCase()}:${lastName(tableName(drop[2]))}`)) return null;
  if (/^drop\b/u.test(head)) return `지운다: ${statement.slice(0, 80)}`;
  if (/^truncate\b/u.test(head)) return `행을 모두 지운다: ${statement.slice(0, 80)}`;
  const write = new RegExp(String.raw`^(insert\s+into|update|delete\s+from)\s+(?:only\s+)?${NAME}`, "iu").exec(statement);
  if (write) {
    const target = tableName(write[2]);
    if (context.fresh.has(target)) return null;
    // 지우기·고쳐 쓰기는 크기와 무관하게 되돌릴 수 없다. 더하기만 작은 표에 허용한다(account_pass 이력 채우기 같은 것).
    if (!/^insert/u.test(head)) return `기존 표 ${target}의 행을 고치거나 지운다(되돌릴 수 없다)`;
    if (isSmall(target) || (/\bvalues\b/u.test(head) && !/\bselect\b/u.test(head))) return null;
    return `큰 표 ${target}에 대량으로 쓴다(backfill은 마이그레이션 밖에서 나눠 한다)`;
  }
  return `판정할 수 없는 문장: ${statement.slice(0, 80)}`;
}

/**
 * 대기 마이그레이션 묶음을 판정한다. `migrations`는 적용 순서대로 `{ path, sql }`이고, `modifiedExisting`은 직전 릴리스에
 * 이미 있던 마이그레이션 파일 중 바뀌거나 지워진 경로다(운영에 이미 적용된 SQL을 고치면 운영과 저장소가 갈라진다).
 */
export function judgeMigrationSafety({ migrations, modifiedExisting = [] }) {
  const reasons = modifiedExisting.map((path) => `이미 릴리스된 마이그레이션을 고쳤다: ${path}`);
  const statements = migrations.flatMap(({ path, sql }) => splitStatements(sql).map((statement) => ({ path, statement })));
  const texts = statements.map(({ statement }) => statement);
  const context = { fresh: createdTables(texts), recreated: recreatedObjects(texts) };
  for (const { path, statement } of statements) {
    const reason = judgeStatement(statement, context);
    if (reason) reasons.push(`${path}: ${reason}`);
  }
  return { safe: reasons.length === 0, reasons };
}
