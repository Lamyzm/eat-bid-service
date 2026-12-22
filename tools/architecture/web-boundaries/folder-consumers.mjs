/**
 * @module 책임: 화면의 일 폴더(`_<일>/`)마다 그 폴더를 지울 때 함께 고쳐야 할 바깥 파일을 세어, 화면을 조립하는 파일과 그 밖의 파일로 나눠 보인다(#1233).
 *
 * gate가 아니라 보고다. 일 폴더를 page·로더·화면 조립이 부르는 것은 정상이라 총수로 막으면 멀쩡한 폴더가 걸린다. 조립 밖만 막으면 파일을 화면
 * `_utils/`로 옮겨 수만 낮추는 길이 생기고, 그러면 폴더를 지워도 기능이 남아 오히려 나빠진다. 그래서 수를 보이고 판단은 구조 리뷰에 맡긴다.
 */
import path from "node:path";
import ts from "typescript";
import { privateOwner, workUnitOf } from "./import-graph.mjs";

const SOURCE_ROOT = "apps/web/src";
const APP = `${SOURCE_ROOT}/app/`;

function resolveImport(from, specifier, files) {
  let base;
  if (specifier.startsWith("@/")) base = `${SOURCE_ROOT}/${specifier.slice(2)}`;
  else if (specifier.startsWith(".")) base = path.posix.join(path.posix.dirname(from), specifier);
  else return undefined;
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((candidate) => files.has(candidate));
}

/** 그 화면을 조립하는 자리인가: 주소 폴더에 바로 놓인 Next 파일·로더(탭처럼 그 아래 주소도 포함)와 화면 `_components/`. */
function assembles(file, folder) {
  const screen = privateOwner(`${folder}/x.ts`).owner;
  if (!file.startsWith(`${screen}/`)) return false;
  const rest = file.slice(screen.length + 1);
  return rest.startsWith("_components/") || !rest.split("/").some((segment) => segment.startsWith("_"));
}

/**
 * @param {[string, string][]} sources Web production 파일의 `[경로, 글]`. 바깥 파일을 찾으려면 `apps/web/src` 전체를 넘긴다.
 * @returns {{ folder: string, files: number, assembly: string[], outside: string[] }[]} 조립 밖이 많은 차례
 */
export function folderConsumers(sources) {
  const files = new Set(sources.map(([file]) => file));
  const folders = new Map();
  for (const file of files) {
    const folder = workUnitOf(file);
    if (!folder) continue;
    if (!folders.has(folder)) folders.set(folder, { files: 0, consumers: new Set() });
    folders.get(folder).files += 1;
  }
  for (const [file, source] of sources) {
    // type import와 다시 내보내기도 폴더를 지우면 깨지므로 값 import와 똑같이 센다.
    for (const { fileName } of ts.preProcessFile(source, true, true).importedFiles) {
      const target = resolveImport(file, fileName, files);
      const folder = target && workUnitOf(target);
      if (folder && folder !== workUnitOf(file)) folders.get(folder).consumers.add(file);
    }
  }
  return [...folders]
    .map(([folder, { files: count, consumers }]) => {
      const sorted = [...consumers].sort();
      return {
        folder,
        files: count,
        assembly: sorted.filter((file) => assembles(file, folder)),
        outside: sorted.filter((file) => !assembles(file, folder)),
      };
    })
    .sort(
      (a, b) => b.outside.length - a.outside.length || b.assembly.length - a.assembly.length || a.folder.localeCompare(b.folder),
    );
}

/** 그 경로 아래의 일 폴더, 또는 그 경로를 품은 일 폴더만 남긴다. */
export function foldersWithin(rows, paths) {
  const wanted = paths.map((target) => target.replaceAll("\\", "/").replace(/\/+$/u, ""));
  return rows.filter(({ folder }) => wanted.some((target) => `${folder}/`.startsWith(`${target}/`) || target.startsWith(`${folder}/`)));
}

const short = (file) => file.replace(APP, "").replace(`${SOURCE_ROOT}/`, "");

/** 위에서부터 `top`개만(0이면 모두) 표로 쓴다. 조립은 어디인지 뻔하므로 조립 밖 파일만 이름을 적는다. */
export function consumersTable(rows, top) {
  const shown = top > 0 ? rows.slice(0, top) : rows;
  return [
    "| 일 폴더 | 파일 | 바깥 파일 | 조립 | 조립 밖 | 조립 밖 파일 |",
    "| --- | ---: | ---: | ---: | ---: | --- |",
    ...shown.map(
      ({ folder, files, assembly, outside }) =>
        `| \`${short(folder)}\` | ${files} | ${assembly.length + outside.length} | ${assembly.length} | ${outside.length} | ${outside.map((file) => `\`${short(file)}\``).join(", ")} |`,
    ),
  ].join("\n");
}
