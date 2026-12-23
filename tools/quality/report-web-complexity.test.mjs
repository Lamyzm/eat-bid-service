import assert from "node:assert/strict";
import test from "node:test";
import { measure, parseArgs, rank, report, signalsOf, table } from "./report-web-complexity.mjs";
import { isCodeFile } from "./web-source-files.mjs";

test("상태·effect·hook 호출을 세고 hook이 돌려주는 객체 칸 수를 잰다", () => {
  const source = [
    "export function useBoard() {",
    "  const [a, setA] = useState(0);",
    "  const [b] = useReducer(reduce, 0);",
    "  useEffect(() => {}, []);",
    "  const query = useQuery({});",
    "  const inner = () => ({ x: 1, y: 2, z: 3, w: 4, v: 5, u: 6, t: 7, s: 8, r: 9 });",
    "  return { a, setA, b, query };",
    "}",
  ].join("\n");
  const row = measure(source, "use-board.ts");
  assert.equal(row.state, 2);
  assert.equal(row.effects, 1);
  assert.equal(row.hookCalls, 4);
  assert.equal(row.hookReturns, 4, "안쪽 함수의 반환은 hook 반환 칸에 세지 않는다");
});

test("삼항 깊이는 겹친 삼항만 세고 JSX 요소와 함수 안에서는 새로 센다", () => {
  const nested = "const x = a ? b : c ? d : e;";
  assert.equal(measure(nested, "a.ts").ternary, 2);
  const jsx = "const X = () => (a ? <div>{b ? 1 : 2}</div> : null);";
  assert.equal(measure(jsx, "a.tsx").ternary, 1);
  const inFunction = "const x = a ? () => (b ? 1 : 2) : 0;";
  assert.equal(measure(inFunction, "a.ts").ternary, 1);
});

test("props는 구조 분해 이름과 이 파일에서 선언한 형의 칸 가운데 많은 쪽이고 boolean 칸을 따로 센다", () => {
  const source = [
    "type Base = { open: boolean; busy?: boolean | undefined };",
    "type Props = Readonly<Base & { title: string; onClose: () => void }>;",
    "export function Panel({ title }: Props) { return null; }",
  ].join("\n");
  const row = measure(source, "panel.tsx");
  assert.equal(row.props, 4);
  assert.equal(row.booleanProps, 2);
});

test("줄 수는 300줄 gate와 같은 셈을 쓰고 크기 waiver 표지를 읽는다", () => {
  const source = "// @boundary-waiver source-file-size owner=#1 reason=\"이유\" splitTrigger=\"조건\"\nconst a = 1;\n";
  const row = measure(source, "a.ts");
  assert.equal(row.lines, 2);
  assert.equal(row.waiver, true);
});

test("신호는 단서 값에 닿은 칸이고 신호가 많은 파일이 위로 오른다", () => {
  const rows = report([
    ["small.ts", "const a = 1;\n"],
    ["big.ts", `${"const a = b ? c : d ? e : f;\n".repeat(260)}`],
  ]);
  assert.equal(rows[0].path, "big.ts");
  assert.deepEqual(signalsOf(rows[0]), ["lines", "ternary"]);
  assert.deepEqual(rank(rows).map((row) => row.path), ["big.ts", "small.ts"]);
  const rendered = table(rows, 0);
  assert.match(rendered, /\| `big\.ts` \| \*\*260\*\* \|/);
});

test("시험·fixture·선언 파일은 표에서 빠지고 인자는 -- 와 --ref·--top·--json·--folders를 읽는다", () => {
  assert.equal(isCodeFile("apps/web/src/a.test.ts"), false);
  assert.equal(isCodeFile("apps/web/src/__fixtures__/a.ts"), false);
  assert.equal(isCodeFile("apps/web/src/types/x.d.ts"), false);
  assert.equal(isCodeFile("apps/web/src/a.tsx"), true);
  assert.deepEqual(parseArgs(["--", "--ref", "origin/main", "--top", "0", "--json", "x"]), {
    ref: "origin/main",
    top: 0,
    json: true,
    folders: false,
    paths: ["x"],
  });
  assert.equal(parseArgs(["--", "--folders"]).folders, true);
  assert.deepEqual(parseArgs([]).paths, ["apps/web/src"]);
});
