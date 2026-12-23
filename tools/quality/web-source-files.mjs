/** @module 책임: Web 보고(복잡도 표·일 폴더 표)가 함께 쓰는 production 소스 읽기를 둔다. 작업 폴더나 옛 커밋에서 `[저장소 상대 경로, 글]`을 내고 시험·표본·선언 파일을 뺀다. */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const CODE_FILE = /\.(ts|tsx)$/;
const SKIP_FILE = /(\.test\.|\.spec\.|\.d\.ts$|\/__fixtures__\/|\/e2e\/|\/test\/)/;
const GIT = { maxBuffer: 1 << 28 };

export const isCodeFile = (file) => CODE_FILE.test(file) && !SKIP_FILE.test(`/${file}`);

function walkDirectory(directory, out) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && entry.name !== ".next") walkDirectory(full, out);
    } else out.push(full);
  }
  return out;
}

function readWorkingTree(targets) {
  const files = [];
  for (const target of targets) {
    const all = statSync(target).isDirectory() ? walkDirectory(target, []) : [target];
    for (const file of all) {
      const relative = path.relative(process.cwd(), file).split(path.sep).join("/");
      if (isCodeFile(relative)) files.push([relative, readFileSync(file, "utf8")]);
    }
  }
  return files;
}

/**
 * 옛 커밋의 파일. 셸 없이 git을 불러 괄호 든 route group 경로를 그대로 넘긴다. 파일마다 `git show`를 띄우면 Web 전체를 읽는 데 1분이 넘어
 * `cat-file --batch` 하나로 읽는다. 응답은 `<sha> blob <바이트 수>\n<글>\n`이 물어본 차례대로 이어진다.
 */
function readAtRef(ref, targets) {
  const listed = execFileSync("git", ["ls-tree", "-r", "-z", "--name-only", ref, "--", ...targets], { ...GIT, encoding: "utf8" });
  const names = listed.split("\0").filter((file) => file && isCodeFile(file));
  if (names.length === 0) return [];
  const output = execFileSync("git", ["cat-file", "--batch"], { ...GIT, input: names.map((file) => `${ref}:${file}\n`).join("") });
  let at = 0;
  return names.map((file) => {
    const headEnd = output.indexOf(10, at);
    const size = Number(output.toString("utf8", at, headEnd).split(" ")[2]);
    if (!Number.isInteger(size)) throw new Error(`${ref}의 ${file}을 읽지 못했습니다.`);
    const start = headEnd + 1;
    at = start + size + 1;
    return [file, output.toString("utf8", start, start + size)];
  });
}

/** `ref`가 null이면 작업 폴더를 읽는다. */
export function readWebSources({ ref, paths }) {
  return ref ? readAtRef(ref, paths) : readWorkingTree(paths);
}
