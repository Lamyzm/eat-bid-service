/**
 * @module 책임: 배포 뒤 확인용 읽기 전용 기계 principal의 준비·토큰 발급·회수에 쓸 SQL과 토큰을 만들어 보여 준다(ADR 0088).
 *
 * 이 스크립트는 DB에 접속하지 않는다. 운영 DB 쓰기는 사람이 `docs/operations/machine-credential.md` 절차대로 SQL을 보고 직접
 * 실행한다 — 스크립트가 운영 DB에 쓰면 그 쓰기의 판단이 사람이 아니라 스크립트에 있게 된다. 토큰 원문은 이 출력에만 있고
 * DB에는 sha256만 들어간다.
 */
import { createHash, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";

/** 서버의 `MACHINE_TOKEN_PATTERN`(apps/server/src/platform/auth/machine-credential.ts)과 같은 꼴이다. 시험이 둘을 대조한다. */
export const MACHINE_TOKEN_PATTERN = /^ebm_[A-Za-z0-9_-]{43}$/u;
const DEFAULT_DAYS = 90;
const MAX_DAYS = 400;

export function newMachineToken(random = randomBytes) {
  return `ebm_${random(32).toString("base64url")}`;
}

export function machineTokenSha256(token) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** SQL 문자열 상수로 넣을 라벨이다. 따옴표를 두 번 써서 문장을 깨지 않게 한다. */
function literal(text) {
  return `'${String(text).replaceAll("'", "''")}'`;
}

function positiveId(value, name) {
  if (!/^[1-9][0-9]*$/u.test(String(value ?? ""))) throw new Error(`${name}는 양의 정수여야 합니다: ${value}`);
  return String(value);
}

/**
 * 확인 전용 principal·workspace를 한 거래로 만들고 사업장 하나를 등록한다. 자리(seat)는 주지 않는다 — 기계 workspace가 공고
 * 배정에 끼면 안 된다. 사업장은 장부가 실제 행을 싣도록 공고를 꾸준히 넣는 업체로 고른다.
 */
export function setupSql({ businessNumber, workspaceName = "배포 확인(기계)" }) {
  if (!/^[0-9]{10}$/u.test(String(businessNumber ?? ""))) throw new Error(`사업자등록번호는 숫자 10자리여야 합니다: ${businessNumber}`);
  return `begin;
with created_principal as (
  insert into app.principal default values returning principal_id
), created_workspace as (
  insert into app.workspace (name) values (${literal(workspaceName)}) returning workspace_id
), membership as (
  insert into app.workspace_membership (workspace_id, principal_id, role)
  select created_workspace.workspace_id, created_principal.principal_id, 'owner'
  from created_principal, created_workspace
  returning workspace_id, principal_id
), defaults as (
  insert into app.principal_default_workspace (principal_id, workspace_id)
  select principal_id, workspace_id from membership
  returning principal_id, workspace_id
)
insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
select workspace_id, ${literal(businessNumber)}, principal_id from defaults
returning registered_business_id, workspace_id, registered_by_principal_id as principal_id;
commit;
`;
}

/** 새 토큰과 그 해시를 넣는 SQL을 만든다. 만료는 DB 시각 기준이라 이 PC의 시계가 틀려도 어긋나지 않는다. */
export function issueSql({ principalId, label, days = DEFAULT_DAYS, token }) {
  const id = positiveId(principalId, "principal id");
  const period = Number(days);
  if (!Number.isInteger(period) || period < 1 || period > MAX_DAYS) throw new Error(`유효 일수는 1~${MAX_DAYS}일이어야 합니다: ${days}`);
  if (!String(label ?? "").trim()) throw new Error("라벨에는 누가 왜 발급했는지를 적어야 합니다.");
  if (!MACHINE_TOKEN_PATTERN.test(token)) throw new Error("토큰 꼴이 서버가 받는 꼴과 다릅니다.");
  return `insert into app.machine_credential (principal_id, token_sha256, label, expires_at)
values (${id}, ${literal(machineTokenSha256(token))}, ${literal(label)}, now() + interval '${period} days')
returning machine_credential_id, expires_at;
`;
}

/** 회수는 행을 지우지 않고 시각을 채운다. 해시로 고르므로 토큰 원문 없이도 회수할 수 있다. */
export function revokeSql({ machineCredentialId }) {
  const id = positiveId(machineCredentialId, "machine credential id");
  return `update app.machine_credential set revoked_at = now()
where machine_credential_id = ${id} and revoked_at is null
returning machine_credential_id, revoked_at;
`;
}

function option(argv, name) {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
}

function main(argv = process.argv.slice(2)) {
  const [command] = argv;
  if (command === "setup") {
    process.stdout.write(setupSql({ businessNumber: option(argv, "business-number"), workspaceName: option(argv, "workspace-name") }));
    return;
  }
  if (command === "issue") {
    const token = newMachineToken();
    const sql = issueSql({ principalId: option(argv, "principal"), label: option(argv, "label"), days: option(argv, "days") ?? DEFAULT_DAYS, token });
    process.stdout.write(`-- 아래 토큰을 GitHub secret EATBID_PROBE_TOKEN에 넣는다. 이 화면을 닫으면 다시 볼 수 없다.\n-- token: ${token}\n${sql}`);
    return;
  }
  if (command === "revoke") {
    process.stdout.write(revokeSql({ machineCredentialId: option(argv, "id") }));
    return;
  }
  throw new Error(
    "사용법: node tools/ops/machine-credential.mjs setup --business-number <10자리> | issue --principal <id> --label <누가·왜> [--days 90] | revoke --id <machine_credential_id>",
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
