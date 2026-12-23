/**
 * @module 책임: 서버 운영 파일이 기능 폴더에 있는지와 기능·공용·platform 사이 import 방향을 판정하고(ADR 0131 결정 1·5), 폴더마다 바깥에서
 * 가져다 쓰는 파일을 센다. 폴더 하나를 지웠을 때 고칠 자리가 조립 파일 하나로 남게 한다.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { moduleSpecifiers } from "../check-import-depth.mjs";

const APP_ROOT = "apps/server";
const SOURCE_ROOT = `${APP_ROOT}/src`;
const LAYERS = new Set(["domain", "application", "infrastructure", "presentation"]);
/** 기능이 하나뿐이라 모듈 폴더가 곧 기능 폴더인 모듈(ADR 0131 결정 1). 기능이 둘이 되면 여기서 빼고 폴더를 나눈다. */
const SINGLE_FEATURE_MODULES = new Set(["reference"]);
/**
 * 시험과 표본은 기능을 따라가거나 여러 기능을 함께 띄운다. 폴더를 지울 때 고칠 운영 파일이 아니므로 자리를 보지 않는다. 대신 운영 파일이 이것을
 * import하지 못하게 한다. 그러지 않으면 `testing/`에 둔 운영 코드가 자리·계층·구조 리뷰 검사를 모두 비껴간다.
 */
const TEST_PATH = /\.(?:test|spec)\.[cm]?tsx?$|(?:^|\/)(?:testing|__fixtures__)\//u;
const SOURCE_FILE = /\.[cm]?tsx?$/u;
/**
 * 기능들을 싣기만 하는 파일(`<모듈>/<모듈>.module.ts`도 같다). 이름을 못 박는 까닭은 새 최상위 폴더(`src/common/` 같은)가 조립으로 읽히면 자리와
 * import 규칙을 모두 비껴가는 길이 되기 때문이다.
 */
const ASSEMBLY = /^(?:main\.ts|app\.module\.ts|bootstrap\/.+)$/u;

/** 옛 위반을 줄어들기만 하는 목록에 적을 수 있는 규칙. 나머지 규칙은 옛 위반이 없어 목록을 두지 않는다. */
export const LISTED_RULES = new Set(["file-outside-feature", "platform-imports-module"]);

const REASONS = {
  "production-imports-testing": "운영 파일은 `testing/`, `__fixtures__/`와 시험 파일을 import하지 않는다. 운영에서 쓰는 코드면 기능 폴더의 계층에 둔다(ADR 0131 결정 6).",
  "imports-assembly":
    "조립 파일(`main.ts`, `app.module.ts`, `bootstrap/`, `<모듈>/<모듈>.module.ts`)은 기능을 싣기만 한다. 조립 파일과, 다른 모듈의 provider를 받는 `*.module.ts`만 import한다(ADR 0131 결정 5).",
  "file-outside-feature":
    "새 운영 파일은 `modules/<모듈>/<기능>/<계층>/`이나 `modules/<모듈>/shared/<개념>/<계층>/`에 만든다. 기능 모듈은 `<기능>/<기능>.module.ts`다(ADR 0131 결정 1).",
  "feature-imports-feature": "기능끼리 import하지 않는다. 두 기능이 함께 쓰면 `shared/<개념>/`으로 옮긴다(ADR 0131 결정 5).",
  "shared-imports-feature": "`shared/`는 기능을 import하지 않는다(ADR 0131 결정 5).",
  "outside-imports-finished-feature":
    "자기 `*.module.ts`가 있는 기능 폴더는 조립 파일만 import한다. 함께 쓰는 코드면 `shared/<개념>/`으로 옮긴다(ADR 0131 결정 5).",
  "platform-imports-module": "`platform/`은 `modules/`를 import하지 않는다. adapter는 그 기능의 `*.module.ts`가 만든다(ADR 0131 결정 2).",
};

/** `apps/server/src` 아래 경로가 어느 자리인지 정한다. `folder`가 있으면 그 폴더를 지울 수 있는 단위로 본다. */
export function placeOf(file) {
  const [root, moduleName, ...rest] = file.split("/");
  if (TEST_PATH.test(file)) return { kind: "testing" };
  if (root === "platform") return { kind: "platform" };
  if (ASSEMBLY.test(file)) return { kind: "assembly" };
  if (root !== "modules" || rest.length === 0) return { kind: "outside" };
  if (SINGLE_FEATURE_MODULES.has(moduleName)) return inFolder("feature", moduleName, rest);
  if (rest.length === 1 && rest[0] === `${moduleName}.module.ts`) return { kind: "assembly", assembles: moduleName };
  if (rest.length === 1 || LAYERS.has(rest[0])) return { kind: "outside" };
  if (rest[0] === "shared") return inFolder("shared", `${moduleName}/shared/${rest[1]}`, rest.slice(2));
  return inFolder("feature", `${moduleName}/${rest[0]}`, rest.slice(1));
}

/** 폴더 안에서도 계층이나 module 파일이 아니면 바깥으로 본다. 계층 방향 검사가 폴더 이름으로 판정하므로 계층 없는 파일은 그 검사를 빠져나간다. */
function inFolder(kind, folder, inside) {
  const placed = inside.length === 1 ? inside[0].endsWith(".module.ts") : LAYERS.has(inside[0]);
  return placed ? { kind, folder } : { kind: "outside" };
}

function sourceGraph(directory) {
  const files = readdirSync(directory, { recursive: true })
    .map((entry) => entry.toString().replaceAll("\\", "/"))
    .filter((entry) => SOURCE_FILE.test(entry))
    .sort();
  const byStem = new Map(files.map((file) => [file.replace(SOURCE_FILE, ""), file]));
  const production = files.filter((file) => !TEST_PATH.test(file));
  const edges = production.flatMap((from) => {
    const source = readFileSync(path.join(directory, from), "utf8");
    return moduleSpecifiers(from, source).flatMap(({ text, line }) => {
      // `src/…`는 tsconfig의 baseUrl로 풀린다. type import면 실행 때 사라져 그대로 돌아가므로 상대 경로와 같이 본다.
      if (!text.startsWith(".") && !text.startsWith("src/")) return [];
      const target = path.posix.join(APP_ROOT, text.startsWith("src/") ? "" : path.posix.join("src", path.posix.dirname(from)), text);
      if (!target.startsWith(`${SOURCE_ROOT}/`)) return [];
      const stem = target.slice(SOURCE_ROOT.length + 1).replace(/\.[cm]?[jt]sx?$/u, "");
      const to = byStem.get(stem) ?? byStem.get(`${stem}/index`);
      return to === undefined ? [] : [{ from, to, line }];
    });
  });
  return { files, edges };
}

/**
 * 기능 모듈이 다른 모듈의 조립 파일을 import하는지. 자식 모듈은 부모의 provider를 받지 못하므로, 다른 모듈이 export한 것(이용권 판정 같은)을
 * 주입받으려면 그 모듈을 직접 import해야 한다. 자기 모듈의 조립 파일은 자기를 싣는 파일이라 해당하지 않는다.
 */
function wiresOtherModule(from, to) {
  return from.file.endsWith(".module.ts") && to.assembles !== undefined && from.file.split("/")[1] !== to.assembles;
}

/** 이 import가 어기는 규칙 이름. 어기지 않으면 null이다. */
function brokenDirection(from, to, finished) {
  if (to.kind === "testing") return "production-imports-testing";
  if (from.kind === "platform") return to.kind === "platform" ? null : "platform-imports-module";
  if (to.kind === "assembly") return from.kind === "assembly" || wiresOtherModule(from, to) ? null : "imports-assembly";
  if (to.kind !== "feature" || from.kind === "assembly") return null;
  if (from.kind === "shared") return "shared-imports-feature";
  if (from.kind === "feature") return from.folder === to.folder ? null : "feature-imports-feature";
  return finished.has(to.folder) ? "outside-imports-finished-feature" : null;
}

export function inspectFeatureFolders({ repoRoot }) {
  const { files, edges } = sourceGraph(path.join(path.resolve(repoRoot), SOURCE_ROOT));
  const places = new Map(files.map((file) => [file, placeOf(file)]));
  // 배선까지 옮긴 폴더만 "다 옮긴 기능"이다. 옮기는 중인 기능에 새 파일을 더할 때는 아직 옛 자리에 있는 그 기능의 파일이 새 폴더를 쓸 수 있어야 한다.
  const finished = new Set(files.filter((file) => file.endsWith(".module.ts")).map((file) => places.get(file).folder).filter(Boolean));

  const findings = files
    .filter((file) => places.get(file).kind === "outside")
    .map((file) => finding({ rule: "file-outside-feature", file, line: 1 }));
  for (const { from, to, line } of edges) {
    const rule = brokenDirection({ file: from, ...places.get(from) }, places.get(to), finished);
    if (rule) findings.push(finding({ rule, file: from, line, target: to }));
  }
  return { findings, folders: outsideUsers(places, edges) };
}

function finding({ rule, file, line, target }) {
  const repositoryPath = `${SOURCE_ROOT}/${file}`;
  const key = target === undefined ? repositoryPath : `${repositoryPath} -> ${SOURCE_ROOT}/${target}`;
  return { rule, key, path: repositoryPath, line, reason: target === undefined ? REASONS[rule] : `${target}을(를) import한다. ${REASONS[rule]}` };
}

/** 폴더마다 바깥에서 import하는 운영 파일. 그 폴더를 지울 때 고칠 파일이고, 서버 구조 리뷰의 첫 칸에 적는 수다. */
function outsideUsers(places, edges) {
  const folders = new Map();
  for (const place of places.values()) if (place.folder) folders.set(place.folder, new Set());
  for (const { from, to } of edges) {
    const { folder } = places.get(to);
    if (folder && places.get(from).folder !== folder) folders.get(folder).add(from);
  }
  return new Map([...folders].sort(([left], [right]) => (left < right ? -1 : 1)).map(([folder, users]) => [folder, [...users].sort()]));
}
