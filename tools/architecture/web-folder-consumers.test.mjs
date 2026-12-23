import assert from "node:assert/strict";
import test from "node:test";
import { consumersTable, folderConsumers, foldersWithin } from "./web-boundaries/folder-consumers.mjs";

const SCREEN = "apps/web/src/app/(workspace)/results";
const ONE = "export const one = 1;\n";

function row(files, folder = `${SCREEN}/_mine`) {
  return folderConsumers(files).find((candidate) => candidate.folder === folder);
}

test("일 폴더를 바깥에서 가져다 쓰는 파일을 한 번씩 세고 같은 폴더 안의 import는 세지 않는다", () => {
  const mine = row([
    [`${SCREEN}/_mine/components/table.tsx`, "import { one } from '../utils/one';\n"],
    [`${SCREEN}/_mine/utils/one.ts`, ONE],
    [`${SCREEN}/page.tsx`, "import { Table } from './_mine/components/table';\nimport { one } from '@/app/(workspace)/results/_mine/utils/one';\n"],
  ]);

  assert.equal(mine.files, 2);
  assert.deepEqual(mine.assembly, [`${SCREEN}/page.tsx`]);
  assert.deepEqual(mine.outside, []);
});

test("Next 파일·로더(아래 주소 포함)·화면 _components는 조립이고 다른 일 폴더와 화면 공용 계산은 조립 밖이다", () => {
  const use = "import { one } from '@/app/(workspace)/results/_mine/utils/one';\n";
  const mine = row([
    [`${SCREEN}/_mine/utils/one.ts`, ONE],
    [`${SCREEN}/page.tsx`, use],
    [`${SCREEN}/load-results.ts`, use],
    [`${SCREEN}/_components/results-screen.tsx`, use],
    [`${SCREEN}/others/page.tsx`, use],
    [`${SCREEN}/others/_awards/components/list.tsx`, use],
    [`${SCREEN}/_others/components/list.tsx`, use],
    [`${SCREEN}/_utils/present.ts`, use],
    ["apps/web/src/app/(workspace)/today/page.tsx", use],
  ]);

  assert.deepEqual(mine.assembly, [`${SCREEN}/_components/results-screen.tsx`, `${SCREEN}/load-results.ts`, `${SCREEN}/others/page.tsx`, `${SCREEN}/page.tsx`]);
  assert.deepEqual(mine.outside, [
    `${SCREEN}/_others/components/list.tsx`,
    `${SCREEN}/_utils/present.ts`,
    `${SCREEN}/others/_awards/components/list.tsx`,
    "apps/web/src/app/(workspace)/today/page.tsx",
  ]);
});

test("type import·다시 내보내기·동적 import도 지우면 고쳐야 하므로 세고, 아무도 안 쓰는 폴더는 0으로 남긴다", () => {
  const files = [
    [`${SCREEN}/_mine/utils/one.ts`, ONE],
    [`${SCREEN}/_lonely/utils/two.ts`, ONE],
    [`${SCREEN}/_a/utils/a.ts`, "import type { One } from '../../_mine/utils/one';\n"],
    [`${SCREEN}/_b/utils/b.ts`, "export { one } from '../../_mine/utils/one';\n"],
    [`${SCREEN}/_c/utils/c.ts`, "const load = () => import('../../_mine/utils/one');\n"],
  ];

  assert.equal(row(files).outside.length, 3);
  assert.deepEqual(row(files, `${SCREEN}/_lonely`), { folder: `${SCREEN}/_lonely`, files: 1, assembly: [], outside: [] });
});

test("경로로 좁히면 그 화면의 일 폴더나 그 안의 파일이 든 일 폴더만 남긴다", () => {
  const rows = folderConsumers([
    [`${SCREEN}/_mine/utils/one.ts`, ONE],
    [`${SCREEN}/_others/utils/two.ts`, ONE],
    ["apps/web/src/app/(workspace)/results-old/_x/utils/x.ts", ONE],
  ]);
  const names = (paths) => foldersWithin(rows, paths).map((candidate) => candidate.folder);

  assert.deepEqual(names([SCREEN]), [`${SCREEN}/_mine`, `${SCREEN}/_others`]);
  assert.deepEqual(names([`${SCREEN}/_mine/`]), [`${SCREEN}/_mine`]);
  assert.deepEqual(names([`${SCREEN}/_mine/utils/one.ts`]), [`${SCREEN}/_mine`]);
});

test("조립 밖에서 많이 쓰는 폴더가 위로 오고 표에 합계와 조립 밖 파일 이름이 보인다", () => {
  const use = "import { one } from '@/app/(workspace)/results/_mine/utils/one';\n";
  const rows = folderConsumers([
    [`${SCREEN}/_a/utils/a.ts`, use],
    [`${SCREEN}/_mine/utils/one.ts`, ONE],
    [`${SCREEN}/page.tsx`, `${use}import { a } from './_a/utils/a';\n`],
  ]);

  assert.deepEqual(rows.map((candidate) => candidate.folder), [`${SCREEN}/_mine`, `${SCREEN}/_a`]);
  assert.match(consumersTable(rows, 0), /\| `\(workspace\)\/results\/_mine` \| 1 \| 2 \| 1 \| 1 \| `\(workspace\)\/results\/_a\/utils\/a\.ts` \|/u);
  assert.equal(consumersTable(rows, 1).split("\n").length, 3);
});
