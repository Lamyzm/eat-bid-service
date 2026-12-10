/** @module 책임: 배포물에 실리는 제3자 의존성(pnpm prod·dataplane uv no-dev)의 라이선스를 설치된 lock 결과에서 읽어 THIRD_PARTY.md 한 파일로 다시 만든다. */
import { execFileSync, execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUTPUT = path.join(ROOT, "THIRD_PARTY.md");

// 라이선스 원천은 손으로 적은 표가 아니라 설치된 패키지의 메타데이터다. 손으로 적으면 lock과 어긋나도 아무도 모른다.
// pnpm: https://pnpm.io/10.x/cli/licenses (`--prod`는 devDependencies를 뺀다)
// Python: 설치된 배포판의 core metadata(License-Expression → License → classifier 순).
const PYTHON_LICENSES = String.raw`
import json, sys
from importlib import metadata
names = json.loads(sys.stdin.read())
out = []
for name in names:
    try:
        dist = metadata.distribution(name)
    except metadata.PackageNotFoundError:
        out.append({"name": name, "version": "", "license": "UNKNOWN"})
        continue
    meta = dist.metadata
    license = meta.get("License-Expression") or ""
    if not license:
        raw = (meta.get("License") or "").strip()
        if raw and "\n" not in raw and len(raw) <= 80:
            license = raw
    if not license:
        classifiers = [c.split("::")[-1].strip() for c in meta.get_all("Classifier") or [] if c.startswith("License ::")]
        license = " / ".join(classifiers) or "UNKNOWN"
    out.append({"name": meta["Name"], "version": dist.version, "license": license})
print(json.dumps(out))
`;

/** pnpm `licenses list --json`의 {라이선스: [패키지]} 꼴을 (이름, 판, 라이선스) 행으로 편다. 워크스페이스 자기 패키지는 뺀다. */
export function flattenPnpmLicenses(report) {
  const rows = [];
  for (const [license, packages] of Object.entries(report)) {
    for (const pkg of packages) {
      if (pkg.name.startsWith("@eatbid/")) continue;
      for (const version of pkg.versions ?? [pkg.version]) {
        rows.push({ name: pkg.name, version, license });
      }
    }
  }
  return sortRows(rows);
}

/** `uv export` requirements 출력에서 패키지 이름만 고른다. 주석·hash·편집 설치(-e) 줄은 버린다. */
export function parseUvExportNames(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && !line.startsWith("-"))
    .map((line) => line.split(/[=<>!~;\s[]/, 1)[0])
    .filter(Boolean);
}

function sortRows(rows) {
  return [...rows].sort((a, b) => a.name.localeCompare(b.name, "en") || a.version.localeCompare(b.version, "en"));
}

function escapeCell(value) {
  return String(value).replaceAll("|", "\\|");
}

function table(rows) {
  const lines = ["| 패키지 | 판 | 라이선스 |", "|---|---|---|"];
  for (const row of rows) lines.push(`| ${escapeCell(row.name)} | ${escapeCell(row.version)} | ${escapeCell(row.license)} |`);
  return lines.join("\n");
}

function summary(rows) {
  const counts = new Map();
  for (const row of rows) counts.set(row.license, (counts.get(row.license) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"))
    .map(([license, count]) => `${escapeCell(license)} ${count}`)
    .join(", ");
}

/** 두 목록을 사람이 읽을 문서로 만든다. 생성 시각을 넣지 않는다 — 같은 lock이면 같은 파일이 나와야 diff가 뜻을 갖는다. */
export function renderThirdPartyMarkdown({ npm, python }) {
  return [
    "# 제3자 라이선스",
    "",
    "배포물(web·server·extension·dataplane 이미지)에 실리는 제3자 의존성과 라이선스다. 개발 도구는 뺐다.",
    "이 파일은 생성물이다. 손으로 고치지 말고 의존성을 바꾼 뒤 아래 명령으로 다시 만든다(#487).",
    "",
    "```sh",
    "pnpm install --frozen-lockfile && uv sync --project apps/dataplane --frozen",
    "node tools/ops/third-party-licenses.mjs",
    "```",
    "",
    "원천: pnpm `licenses list --prod`, dataplane은 `uv export --no-dev`의 패키지를 설치된 메타데이터로 읽었다.",
    "`UNKNOWN`은 패키지가 라이선스를 메타데이터에 적지 않았다는 뜻이며, 배포 전 원문을 직접 확인한다.",
    "플랫폼별 바이너리 패키지(`*-win32-x64`·`*-linux-x64` 등)는 생성한 PC의 것이 실린다. 라이선스는 같은 묶음의 다른 플랫폼과 같다.",
    "dataplane `learn` 그룹(torch와 그 의존성)은 learn 이미지에만 깔리고 개발 PC에는 깔지 않아 이 표에 없다.",
    "",
    `## JavaScript (pnpm, ${npm.length}개)`,
    "",
    `요약: ${summary(npm)}`,
    "",
    table(npm),
    "",
    `## Python (dataplane, ${python.length}개)`,
    "",
    `요약: ${summary(python)}`,
    "",
    table(python),
    "",
  ].join("\n");
}

function readNpm() {
  // Windows에서 pnpm은 .cmd shim이라 shell을 거쳐야 한다. 외부 입력 없이 고정된 명령 한 줄만 넘긴다.
  const json = execSync("pnpm licenses list --prod --json", {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return flattenPnpmLicenses(JSON.parse(json));
}

function readPython() {
  const exported = execFileSync(
    "uv",
    ["export", "--project", "apps/dataplane", "--frozen", "--no-dev", "--no-hashes", "--no-emit-project", "--format", "requirements-txt"],
    { cwd: ROOT, encoding: "utf8" },
  );
  const names = parseUvExportNames(exported);
  const json = execFileSync("uv", ["run", "--project", "apps/dataplane", "--frozen", "python", "-c", PYTHON_LICENSES], {
    cwd: ROOT,
    encoding: "utf8",
    input: JSON.stringify(names),
  });
  return sortRows(JSON.parse(json));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(OUTPUT, renderThirdPartyMarkdown({ npm: readNpm(), python: readPython() }), "utf8");
  console.log(`THIRD_PARTY.md를 다시 만들었다: ${OUTPUT}`);
}
