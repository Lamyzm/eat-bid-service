import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * 컨테이너를 강제로 지우면서 `--volumes`가 없으면 익명 volume이 남는다. 시험 DB가 그렇게 3천 개 넘게 쌓여 시스템 드라이브가
 * 찼다(#1563). 따옴표로 넘기는 인자(`docker("rm", …)`, `["docker", "rm", …]`)와 셸 명령(`docker rm …`)을 함께 본다.
 */
const ARGUMENT_CALL = /docker[\w$]*["']?\s*[([,]\s*\[?\s*(?:["']container["']\s*,\s*)?["']rm["']/giu;
const SHELL_CALL = /docker(?:\.exe)?[ \t]+(?:container[ \t]+)?rm(?![\w-])([^\n;|&`"']*(?:["'`][^\n;|&]*)?)/gu;

const forces = (flag) => flag === "--force" || /^-[a-z]*f[a-z]*$/u.test(flag);
const dropsVolumes = (flag) => flag === "--volumes" || /^-[a-z]*v[a-z]*$/u.test(flag);

/** 여는 괄호 뒤부터 짝이 맞는 닫는 괄호 앞까지다. */
function restOfCall(source, from) {
  let depth = 0;
  for (let index = from; index < source.length; index += 1) {
    if ("([".includes(source[index])) depth += 1;
    else if (")]".includes(source[index]) && (depth -= 1) < 0) return source.slice(from, index);
  }
  return source.slice(from);
}

/** 강제로 지우면서 volume을 남기는 자리의 줄 번호다. */
export function leakingRemovals(source) {
  // 셸의 줄 이음(`\`)은 한 명령으로 읽되, 없앤 줄을 표시해 두어 줄 번호가 밀리지 않게 한다.
  const text = source.replace(/\\\r?\n/gu, "\u0001 ");
  const calls = [
    ...[...text.matchAll(ARGUMENT_CALL)].map((match) => ({
      at: match.index,
      flags: [...restOfCall(text, match.index + match[0].length).matchAll(/["'](-[^"']*)["']/gu)].map(([, flag]) => flag),
    })),
    ...[...text.matchAll(SHELL_CALL)].map((match) => ({
      at: match.index,
      flags: match[1].split(/\s+/u).filter((word) => word.startsWith("-")),
    })),
  ];
  return calls
    .filter(({ flags }) => flags.some(forces) && !flags.some(dropsVolumes))
    .map(({ at }) => text.slice(0, at).split(/[\n\u0001]/u).length)
    .sort((a, b) => a - b);
}

describe("시험 컨테이너를 지우면 익명 volume도 지운다", () => {
  test("volume을 남기는 강제 삭제를 언어별로 찾는다", () => {
    for (const source of [
      'await docker("rm", "--force", name)',
      "await docker('rm', '-f', containerName)",
      'docker(["rm", "--force", name], { allowFailure: true })',
      'spawnSync("docker", ["rm", "-f", name])',
      'subprocess.run(["docker", "rm", "--force", name], check=False)',
      'subprocess.run(\n    ["docker", "container", "rm", "-f", name]\n)',
      '    docker rm -f "$NAME" >/dev/null 2>&1',
      "docker rm \\\n  --force \"$NAME\"",
      "execSync(`docker rm -f ${name}`)",
    ]) assert.notDeepEqual(leakingRemovals(source), [], source);
  });

  test("volume까지 지우거나 강제 삭제가 아닌 자리는 두고 본다", () => {
    for (const source of [
      'await docker("rm", "--force", "--volumes", name)',
      'await docker("rm", "-fv", containerName)',
      'docker(["rm", "--force", "--volumes", name])',
      '    docker rm --force --volumes "$NAME" >/dev/null 2>&1; rm -f "$DIR"/*.dump',
      'docker run --rm -v "$DIR:/dump" image',
      'fixture.git("rm", "-f", ".env")',
      'docker("rm", name)',
    ]) assert.deepEqual(leakingRemovals(source), [], source);
  });

  test("줄 이음이 있는 셸 명령 뒤에서도 줄 번호가 맞다", () => {
    assert.deepEqual(leakingRemovals('docker run --rm \\\n  image\ndocker rm -f "$NAME"\n'), [3]);
  });

  test("추적하는 코드에 volume을 남기는 강제 삭제가 없다", () => {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const self = "tools/dev/docker-volumes.test.mjs";
    const files = execFileSync("git", ["-C", root, "ls-files", "-z", "--", "*.ts", "*.mjs", "*.py", "*.sh"], { encoding: "utf8", windowsHide: true })
      .split("\0")
      .filter((file) => file && file !== self);
    assert.ok(files.includes("tools/dev/container.mjs"), "추적 파일 목록을 읽지 못했다");
    const found = files.flatMap((file) => {
      let source;
      try {
        source = readFileSync(`${root}/${file}`, "utf8");
      } catch (error) {
        if (error.code === "ENOENT") return [];
        throw error;
      }
      return leakingRemovals(source).map((line) => `${file}:${line}`);
    });
    assert.deepEqual(found, [], "docker rm에 --volumes를 붙인다");
  });
});
