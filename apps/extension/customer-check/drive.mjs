/**
 * @module 책임: 열어 둔 점검 크롬을 Playwright 명령줄로 보고 누르는 입구다(`pnpm check:customer:drive -- <명령>`). 고객이 할 수 있는 것만 지나게 한다.
 * 쿠키, 저장소, 요청 머리를 보이거나 아무 코드나 돌리는 명령은 체험 세션을 드러낼 수 있어 받지 않는다.
 */
import { writeFile } from "node:fs/promises";

import { driveArguments, playwrightCli, stopMarkIn } from "./hold-open.mjs";
import { openDirectory } from "./result-directory.mjs";

const ALLOWED = new Set([
  "snapshot", "find", "screenshot",
  "click", "dblclick", "hover", "type", "fill", "press", "select", "check", "uncheck", "mousewheel", "resize",
  "goto", "go-back", "go-forward", "reload",
  "tab-list", "tab-new", "tab-select", "tab-close",
]);

async function drive(command) {
  const [name] = command;
  const directory = await openDirectory();
  if (directory === null) throw new Error("열어 둔 점검이 없습니다. `pnpm check:customer -- … --keep-open`으로 먼저 여세요");
  if (name === "stop") {
    await writeFile(stopMarkIn(directory), "");
    return "점검 크롬을 닫습니다.";
  }
  if (!ALLOWED.has(name)) throw new Error(`쓸 수 있는 명령은 ${[...ALLOWED, "stop"].join(", ")}입니다: ${name ?? "없음"}`);
  const { stdout } = await playwrightCli(directory, ...driveArguments(command));
  return stdout;
}

await drive(process.argv.slice(2).filter((argument, index) => index > 0 || argument !== "--")).then(
  (text) => console.log(text),
  (error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  },
);
