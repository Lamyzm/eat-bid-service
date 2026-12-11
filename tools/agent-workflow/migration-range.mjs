/**
 * @module 책임: 두 커밋 사이에 바뀐 Drizzle 마이그레이션을 git에서 읽어 안전 판정기에 넘긴다. 병합 뒤 릴리스 판정(직전 태그→main)과
 * 병합 전 PR 검사(base→PR 병합 커밋)가 같은 읽기를 써야 두 고리가 같은 문장을 같은 이유로 가른다(ADR 0091·0119).
 */
import { judgeMigrationSafety } from "./migration-safety.mjs";

/** 이 경로가 바뀐 변경은 마이그레이션 안전 판정을 거친다(ADR 0091). */
export const MIGRATION_PATH = "packages/db/drizzle";

/**
 * 바뀐 마이그레이션 변경을 모은다. 입력은 `git diff --name-status -z`의 NUL 구분 출력이다 — 줄 단위 출력은
 * core.quotePath가 한글 등 비ASCII 경로를 따옴표로 감싸 `migration.sql` 끝맺음 판정을 속인다(2026-12-10 반증 리뷰).
 * 새로 더한 `migration.sql`은 적용 순서(폴더 이름 = 시각)대로 내용을 읽고, 기준 커밋에 이미 있던 `migration.sql`을
 * 고치거나 지우거나 옮긴 것은 따로 센다. 읽지 못한 `migration.sql`은 `unreadable`에 넣어 판정기가 보류하게 한다.
 */
export function collectMigrationChanges(nameStatusZ, readFile) {
  const fields = nameStatusZ.split("\0");
  const paths = [];
  const added = [];
  const modifiedExisting = [];
  for (let index = 0; index < fields.length; ) {
    const status = fields[index];
    if (!status) {
      index += 1;
      continue;
    }
    const pathCount = /^[RC]/u.test(status) ? 2 : 1;
    const entryPaths = fields.slice(index + 1, index + 1 + pathCount);
    index += 1 + pathCount;
    const path = entryPaths.at(-1);
    paths.push(path);
    if (status === "A" && path.endsWith("/migration.sql")) added.push(path);
    else if (entryPaths.some((candidate) => candidate.endsWith("/migration.sql"))) modifiedExisting.push(entryPaths[0]);
  }
  added.sort();
  const migrations = [];
  const unreadable = [];
  for (const path of added) {
    try {
      migrations.push({ path, sql: readFile(path) });
    } catch {
      unreadable.push(path);
    }
  }
  return { paths, modifiedExisting, migrations, unreadable };
}

/** 기준 커밋에 있던 마이그레이션 SQL을 적용 순서대로 읽는다. 판정기가 제약 교체와 이미 만든 extension을 알아보는 데 쓴다. */
function priorMigrationSql(commit, git) {
  return git(["-c", "core.quotePath=false", "ls-tree", "-r", "-z", "--name-only", commit, "--", MIGRATION_PATH])
    .split("\0")
    .filter((path) => path.endsWith("/migration.sql"))
    .sort()
    .map((path) => git(["show", `${commit}:${path}`]));
}

/**
 * `base`에서 `head`까지 바뀐 마이그레이션을 판정한다. `git`은 인자 배열을 받아 stdout을 돌려주는 함수다 — 실행 방식(작업 폴더·
 * 오류 처리)은 부르는 쪽이 정한다. 반환은 바뀐 경로 묶음(`changes`)과 판정(`safety`)이다.
 */
export async function judgeMigrationRange({ base, head, git }) {
  const changes = collectMigrationChanges(
    git(["-c", "core.quotePath=false", "diff", "--name-status", "-z", "--find-renames", base, head, "--", MIGRATION_PATH]),
    (path) => git(["show", `${head}:${path}`]),
  );
  const safety = await judgeMigrationSafety({ ...changes, priorSql: changes.paths.length > 0 ? priorMigrationSql(base, git) : [] });
  return { changes, safety };
}
