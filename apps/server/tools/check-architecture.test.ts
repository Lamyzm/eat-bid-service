import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { checkArchitecture } from "./check-architecture";

const fixtureRoots: string[] = [];

afterEach(() => {
  for (const root of fixtureRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function write(root: string, path: string, contents: string): void {
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, contents);
}

function fixture(files: Record<string, string>, paths: Record<string, string[]> = {}): string {
  const root = mkdtempSync(join(tmpdir(), "eatbid-architecture-"));
  fixtureRoots.push(root);
  write(root, "tsconfig.json", JSON.stringify({
    compilerOptions: {
      strict: true,
      target: "ES2022",
      module: "commonjs",
      moduleResolution: "node",
      experimentalDecorators: true,
      baseUrl: ".",
      paths,
    },
    include: ["src/**/*.ts"],
  }));
  write(root, "node_modules/@nestjs/common/index.d.ts", [
    "export declare function Module(metadata: unknown): ClassDecorator;",
    "export declare function Controller(path?: string): ClassDecorator;",
  ].join("\n"));
  for (const moduleName of ["drizzle-orm", "postgres", "@eatbid/db", "effect", "zod"]) {
    write(root, `node_modules/${moduleName}/index.d.ts`, "export declare const dependency: unique symbol;\n");
  }
  write(root, "node_modules/effect/Effect.d.ts", [
    "export declare function runPromise<A>(effect: A): Promise<A>;",
    "export declare function runPromiseExit<A>(effect: A): Promise<A>;",
  ].join("\n"));
  write(root, "src/platform/effect/effect.module.ts", "export class EffectModule {}\n");
  write(root, "src/app.module.ts", [
    'import { Module } from "@nestjs/common";',
    'import { EffectModule } from "./platform/effect/effect.module";',
    "@Module({ imports: [EffectModule] })",
    "export class AppModule {}",
  ].join("\n"));
  for (const [path, contents] of Object.entries(files)) write(root, path, contents);
  return join(root, "tsconfig.json");
}

function rules(projectPath: string): string[] {
  return checkArchitecture({ projectPath }).map((violation) => violation.rule);
}

describe("TypeScript resolution 기반 server architecture", () => {
  test("기능 폴더의 testing 아래 파일은 운영 코드가 아니라서 어느 운영체제에서도 보지 않는다", () => {
    const upward = 'import { reader } from "../infrastructure/reader";\nexport const value = reader;';
    const files = {
      "src/modules/alpha/infrastructure/reader.ts": "export const reader = 1;\n",
      "src/modules/alpha/testing/application/harness.ts": upward.replace("../", "../../"),
    };
    expect(rules(fixture(files))).toEqual([]);
    expect(rules(fixture({ ...files, "src/modules/alpha/application/use-case.ts": upward }))).not.toEqual([]);
  });

  test("import-only 조립 원칙을 지킨 fixture는 허용한다", () => {
    expect(checkArchitecture({ projectPath: fixture({}) })).toEqual([]);
  });

  test.each(["drizzle-orm", "postgres", "@eatbid/db"])(
    "controller가 %s package를 직접 import하면 거부한다",
    (packageName) => {
      const projectPath = fixture({
        "src/modules/orders/presentation/http/orders.controller.ts": `import { dependency } from "${packageName}"; export const leak = dependency;`,
      });
      expect(rules(projectPath)).toContain("controller-database-boundary");
    },
  );

  test("controller의 database package CommonJS require를 거부한다", () => {
    const projectPath = fixture({
      "src/modules/orders/presentation/http/orders.controller.ts": 'const database = require("@eatbid/db"); export const leak = database;',
    });
    expect(rules(projectPath)).toContain("controller-database-boundary");
  });

  test("controller의 database package literal dynamic import를 거부한다", () => {
    const projectPath = fixture({
      "src/modules/orders/presentation/http/orders.controller.ts": 'export const leak = () => import("drizzle-orm");',
    });
    expect(rules(projectPath)).toContain("controller-database-boundary");
  });

  test.each(["require(packageName)", "import(packageName)"])(
    "%s를 통한 non-literal module 참조를 거부한다",
    (expression) => {
      const projectPath = fixture({
        "src/modules/orders/application/load.ts": `const packageName = "effect"; export const load = () => ${expression};`,
      });
      expect(rules(projectPath)).toContain("non-literal-module-reference");
    },
  );

  test("tsconfig alias로 resolve된 controller database-schema import를 거부한다", () => {
    const projectPath = fixture({
      "src/database/schema.ts": "export const table = 1;",
      "src/modules/orders/presentation/http/orders.controller.ts": 'import { table } from "@schema"; export const leak = table;',
    }, { "@schema": ["src/database/schema.ts"] });
    expect(rules(projectPath)).toContain("controller-database-boundary");
  });

  test("tsconfig alias를 통해 DB package root에 닿는 controller를 거부한다", () => {
    const projectPath = fixture({
      "packages/db/src/index.ts": "export const database = 1;",
      "src/modules/orders/presentation/http/orders.controller.ts": 'import { database } from "@database"; export const leak = database;',
    }, { "@database": ["packages/db/src/index.ts"] });
    expect(rules(projectPath)).toContain("controller-database-boundary");
  });

  test("로컬 re-export를 통해 Drizzle에 닿는 controller를 거부한다", () => {
    const projectPath = fixture({
      "src/modules/orders/infrastructure/db-barrel.ts": 'export { dependency } from "drizzle-orm";',
      "src/modules/orders/presentation/http/orders.controller.ts": 'import { dependency } from "../../infrastructure/db-barrel"; export const leak = dependency;',
    });
    expect(rules(projectPath)).toContain("controller-database-boundary");
  });

  test("실제 금지 edge와 controller reachability path를 보고한다", () => {
    const projectPath = fixture({
      "src/modules/orders/infrastructure/db-barrel.ts": '\nexport { dependency } from "drizzle-orm";',
      "src/modules/orders/presentation/http/orders.controller.ts": 'import { dependency } from "../../infrastructure/db-barrel"; export const leak = dependency;',
    });
    const [violation] = checkArchitecture({ projectPath }).filter(
      (item) => item.rule === "controller-database-boundary",
    );
    expect(violation?.file).toBe("src/modules/orders/infrastructure/db-barrel.ts");
    expect(violation?.line).toBe(2);
    expect(violation?.message).toContain(
      "src/modules/orders/presentation/http/orders.controller.ts -> src/modules/orders/infrastructure/db-barrel.ts",
    );
  });

  test("alias로 import한 Nest controller decorator도 찾는다", () => {
    const projectPath = fixture({
      "src/modules/orders/presentation/http/orders.endpoint.ts": [
        'import { Controller as HttpController } from "@nestjs/common";',
        'import { dependency } from "drizzle-orm";',
        '@HttpController("orders")',
        "export class OrdersEndpoint { readonly leak = dependency; }",
      ].join("\n"),
    });
    expect(rules(projectPath)).toContain("controller-database-boundary");
  });

  test("로컬 re-export를 통한 Nest controller decorator도 찾는다", () => {
    const projectPath = fixture({
      "src/platform/http/decorators.ts": 'export { Controller as HttpController } from "@nestjs/common";',
      "src/modules/orders/presentation/http/orders.endpoint.ts": [
        'import { HttpController } from "../../../../platform/http/decorators";',
        'import { dependency } from "postgres";',
        '@HttpController("orders")',
        "export class OrdersEndpoint { readonly leak = dependency; }",
      ].join("\n"),
    });
    expect(rules(projectPath)).toContain("controller-database-boundary");
  });

  test.each(["@nestjs/common", "effect", "drizzle-orm", "zod", "node:http"])(
    "domain code가 %s를 import하면 거부한다",
    (packageName) => {
      const projectPath = fixture({
        "src/modules/orders/domain/order.ts": `import * as forbidden from "${packageName}"; export const leak = forbidden;`,
      });
      expect(rules(projectPath)).toContain("domain-framework-free");
    },
  );

  test.each(["presentation", "infrastructure"])(
    "application code가 자신의 %s layer를 import하면 거부한다",
    (layer) => {
      const projectPath = fixture({
        [`src/modules/orders/${layer}/dependency.ts`]: "export const leak = 1;",
        "src/modules/orders/application/use-case.ts": `import { leak } from "../${layer}/dependency"; export const result = leak;`,
      });
      expect(rules(projectPath)).toContain("application-dependency-direction");
    },
  );

  test("EffectRunner 밖의 alias Effect.runPromise symbol을 거부한다", () => {
    const projectPath = fixture({
      "src/modules/orders/application/use-case.ts": 'import { runPromise as execute } from "effect/Effect"; void execute(1);',
    });
    expect(rules(projectPath)).toContain("effect-runner-only");
  });

  test("EffectRunner 밖의 namespace Effect.runPromiseExit 호출을 거부한다", () => {
    const projectPath = fixture({
      "src/modules/orders/application/use-case.ts": 'import * as Effect from "effect/Effect"; void Effect.runPromiseExit(1);',
    });
    expect(rules(projectPath)).toContain("effect-runner-only");
  });

  test.each(["controllers: [FeatureController]", "providers: [FeatureService]"])(
    "root AppModule metadata에 %s 선언이 있으면 거부한다",
    (declaration) => {
      const projectPath = fixture({
        "src/app.module.ts": [
          'import { Module } from "@nestjs/common";',
          "class FeatureController {}",
          "class FeatureService {}",
          `@Module({ imports: [], ${declaration} })`,
          "export class AppModule {}",
        ].join("\n"),
      });
      expect(rules(projectPath)).toContain("root-module-import-only");
    },
  );

  test("spread가 든 root AppModule metadata를 거부한다", () => {
    const projectPath = fixture({
      "src/app.module.ts": [
        'import { Module } from "@nestjs/common";',
        "class FeatureService {}",
        "const extra = { providers: [FeatureService] };",
        "@Module({ imports: [], ...extra })",
        "export class AppModule {}",
      ].join("\n"),
    });
    expect(rules(projectPath)).toContain("root-module-import-only");
  });

  test.each(["providers", "controllers"])(
    "root AppModule metadata에 계산된 %s key가 있으면 거부한다",
    (key) => {
      const projectPath = fixture({
        "src/app.module.ts": [
          'import { Module } from "@nestjs/common";',
          `const forbiddenKey = "${key}";`,
          "class FeatureDependency {}",
          "@Module({ imports: [], [forbiddenKey]: [FeatureDependency] })",
          "export class AppModule {}",
        ].join("\n"),
      });
      expect(rules(projectPath)).toContain("root-module-import-only");
    },
  );

  test.each(["presentation", "infrastructure"])(
    "feature가 다른 feature의 %s internals를 import하면 거부한다",
    (internalLayer) => {
      const projectPath = fixture({
        [`src/modules/catalog/${internalLayer}/private.ts`]: "export const internal = 1;",
        "src/modules/orders/application/use-case.ts": `import { internal } from "../../catalog/${internalLayer}/private"; export const leak = internal;`,
      });
      expect(rules(projectPath)).toContain("cross-feature-internal-import");
    },
  );

  test("server source dependency graph의 cycle을 거부한다", () => {
    const projectPath = fixture({
      "src/modules/orders/application/a.ts": 'import { b } from "./b"; export const a = b;',
      "src/modules/orders/application/b.ts": 'import { a } from "./a"; export const b = a;',
    });
    expect(rules(projectPath)).toContain("source-dependency-cycle");
  });

  test("순환은 그 안의 import마다 적고, 순환에 파일을 더해도 먼저 있던 위반의 열쇠는 그대로다", () => {
    const cycleKeys = (files: Record<string, string>): string[] => checkArchitecture({ projectPath: fixture(files) })
      .filter(({ rule }) => rule === "source-dependency-cycle").map(({ key }) => key).sort();
    const at = (name: string): string => `src/modules/orders/application/${name}.ts`;
    const files = {
      [at("a")]: 'import { b } from "./b"; export const a = b;',
      [at("b")]: 'import { c } from "./c"; export const b = c;',
      [at("c")]: 'import { a } from "./a"; import { leaf } from "./leaf"; export const c = [a, leaf];',
      [at("leaf")]: "export const leaf = 1;",
    };
    const before = [`${at("a")} -> ${at("b")}`, `${at("b")} -> ${at("c")}`, `${at("c")} -> ${at("a")}`];
    expect(cycleKeys(files)).toEqual(before);
    // 이름이 앞서는 파일을 더해 탐색 순서를 바꾼다. 고리를 하나씩 적던 옛 방식에서는 이때 옛 열쇠가 다른 고리로 바뀌었다.
    const grown = cycleKeys({
      ...files,
      [at("a")]: 'import { b } from "./b"; import { aa } from "./aa"; export const a = [b, aa];',
      [at("aa")]: 'import { c } from "./c"; export const aa = c;',
    });
    expect(grown).toEqual(expect.arrayContaining(before));
    expect(grown).toHaveLength(5);
  });

  test("import 자료형으로 바깥 계층에 닿는 application도 거부한다", () => {
    const projectPath = fixture({
      "src/modules/orders/application/use-case.ts": 'export type Reader = import("../infrastructure/reader").Reader;',
      "src/modules/orders/infrastructure/reader.ts": "export interface Reader { read(): void }",
    });
    expect(rules(projectPath)).toContain("application-dependency-direction");
  });

  test("literal dynamic import로 생긴 source dependency cycle을 거부한다", () => {
    const projectPath = fixture({
      "src/modules/orders/application/a.ts": 'export const a = () => import("./b");',
      "src/modules/orders/application/b.ts": 'export const b = () => import("./a");',
    });
    expect(rules(projectPath)).toContain("source-dependency-cycle");
  });

  test("CommonJS require로 생긴 source dependency cycle을 거부한다", () => {
    const projectPath = fixture({
      "src/modules/orders/application/a.ts": 'export const a = () => require("./b");',
      "src/modules/orders/application/b.ts": 'export const b = () => require("./a");',
    });
    expect(rules(projectPath)).toContain("source-dependency-cycle");
  });
});
