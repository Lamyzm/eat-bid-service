import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

type PackageManifest = {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

const dependencySections = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
] as const;

function json(relativePath: string): PackageManifest {
  return JSON.parse(readFileSync(join(repositoryRoot, relativePath), "utf8"));
}

function text(relativePath: string): string {
  return readFileSync(join(repositoryRoot, relativePath), "utf8");
}

function workspaceManifests(): Array<{ relativePath: string; manifest: PackageManifest }> {
  const workspace = text("pnpm-workspace.yaml");
  const packageSection = workspace.match(/^packages:\s*\n((?:\s+-\s+.+\n?)+)/m)?.[1] ?? "";
  const globs = [...packageSection.matchAll(/^\s*-\s*["']?([^"'\s]+)["']?\s*$/gm)].map(
    (match) => match[1],
  );

  if (globs.length === 0) {
    throw new Error("pnpm workspace has no package globs");
  }

  return globs.flatMap((glob) => {
    const match = /^([^*/]+)\/\*$/.exec(glob);
    if (!match) {
      throw new Error(`Unsupported workspace package glob: ${glob}`);
    }

    const parent = match[1];
    return readdirSync(join(repositoryRoot, parent), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !["node_modules", "dist"].includes(entry.name))
      .flatMap((entry) => {
        const relativePath = `${parent}/${entry.name}/package.json`;
        try {
          return [{ relativePath, manifest: json(relativePath) }];
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            return [];
          }
          throw error;
        }
      });
  });
}

function sourceFiles(relativeDirectory: string): string[] {
  return readdirSync(join(repositoryRoot, relativeDirectory), { withFileTypes: true })
    .flatMap((entry) => {
      const relativePath = `${relativeDirectory}/${entry.name}`;
      if (entry.isDirectory()) return sourceFiles(relativePath);
      return entry.isFile() && relativePath.endsWith(".ts") && !relativePath.endsWith(".test.ts")
        ? [relativePath]
        : [];
    });
}

describe("DDL package 권한 경계", () => {
  test("root migration 명령과 test를 packages/db로 전달한다", () => {
    const root = json("package.json");

    expect(root.scripts?.["db:generate"]).toBe("pnpm --filter @eatbid/db db:generate");
    expect(root.scripts?.["db:migrate"]).toBe("pnpm --filter @eatbid/db db:migrate");
    expect(root.scripts?.["db:push"]).toBeUndefined();
    // `test`는 `test:fast`(서버 밖 시험)와 서버 시험으로 나뉜다. CI는 둘을 다른 job에서 돈다(ADR 0080).
    expect(root.scripts?.test).toContain("pnpm test:fast");
    expect(root.scripts?.["test:fast"]).toContain("pnpm --filter @eatbid/db test");
  });

  test("Drizzle authoring tool을 packages/db 밖의 어느 workspace package에도 두지 않는다", () => {
    // 과거 packages/shared가 두 번째 drizzle.config를 들고 있었다. 특정 package 이름을 다시 고정하면
    // 다음 중복 schema는 다른 이름으로 조용히 생기므로 workspace 전체를 본다(AGENTS 10).
    const outsiders = workspaceManifests().filter(
      ({ relativePath }) => relativePath !== "packages/db/package.json",
    );

    expect(outsiders.length).toBeGreaterThan(0);
    for (const { relativePath, manifest } of outsiders) {
      expect([relativePath, manifest.scripts?.["db:generate"]]).toEqual([relativePath, undefined]);
      expect([relativePath, manifest.scripts?.["db:push"]]).toEqual([relativePath, undefined]);
      expect([relativePath, manifest.devDependencies?.["drizzle-kit"]]).toEqual([relativePath, undefined]);
    }
  });

  test("postgres-js catalog를 정확히 고정하고 server infrastructure consumer만 허용한다", () => {
    const workspace = text("pnpm-workspace.yaml");
    const database = json("packages/db/package.json");
    const server = json("apps/server/package.json");

    expect(workspace).toContain("postgres: 3.4.9");
    expect(database.dependencies?.postgres).toBe("catalog:");
    expect(server.dependencies?.postgres).toBe("catalog:");
    expect(server.dependencies?.["drizzle-orm"]).toBe("catalog:");
    expect(server.dependencies?.["@eatbid/db"]).toBe("workspace:*");
    expect(server.dependencies?.["drizzle-kit"]).toBeUndefined();

    const databaseImports = sourceFiles("apps/server/src").filter((relativePath) =>
      /from\s+["'](?:@eatbid\/db|drizzle-orm|postgres)(?:\/[^"']*)?["']/.test(text(relativePath)));
    expect(databaseImports.every((relativePath) =>
      relativePath.startsWith("apps/server/src/platform/database/")
      || /^apps\/server\/src\/modules\/[^/]+\/(?:[^/]+\/){0,2}infrastructure\/drizzle\//.test(relativePath)))
      .toBe(true);
  });

  test("모든 workspace manifest를 찾아 직접 Drizzle DDL을 packages/db에만 둔다", () => {
    const workspace = workspaceManifests();
    const manifests = [{ relativePath: "package.json", manifest: json("package.json") }, ...workspace];
    const directCommandOwners = new Set<string>();
    const drizzleKitDependencyOwners = new Set<string>();
    const pushOwners = new Set<string>();

    for (const { relativePath, manifest } of manifests) {
      for (const [scriptName, script] of Object.entries(manifest.scripts ?? {})) {
        if (/drizzle-kit\s+(generate|check|migrate)\b/.test(script)) {
          directCommandOwners.add(relativePath);
        }
        if (scriptName === "db:push" || /drizzle-kit\s+push\b|\bdb:push\b/.test(script)) {
          pushOwners.add(relativePath);
        }
      }
      for (const section of dependencySections) {
        if (manifest[section]?.["drizzle-kit"] !== undefined) {
          drizzleKitDependencyOwners.add(relativePath);
        }
      }
    }

    expect(workspace.length).toBeGreaterThan(0);
    expect(workspace.map(({ relativePath }) => relativePath)).toContain("packages/db/package.json");
    expect([...directCommandOwners]).toEqual(["packages/db/package.json"]);
    expect([...drizzleKitDependencyOwners]).toEqual(["packages/db/package.json"]);
    expect([...pushOwners]).toEqual([]);
  });
});

describe("활성 Kubernetes DDL 경로", () => {
  test("legacy schema ConfigMap을 생성하거나 mount하지 않는다", () => {
    const baseDirectory = join(repositoryRoot, "infra/base");
    const activeYaml = readdirSync(baseDirectory)
      .filter((name) => /\.ya?ml$/.test(name))
      .map((name) => readFileSync(join(baseDirectory, name), "utf8"))
      .join("\n");

    expect(activeYaml).not.toContain("db-schema");
    expect(activeYaml).not.toContain("schema.sql");
  });

  test("legacy db-migrate Job 문서를 완전히 제거한다", () => {
    const documents = text("infra/base/app.yaml").split(/^---\s*$/m);
    const legacyJobs = documents.filter(
      (document) => /kind:\s*Job\b/.test(document) && /name:\s*db-migrate\b/.test(document),
    );

    expect(legacyJobs).toEqual([]);
  });
});

describe("migration image 계약", () => {
  test("monorepo root에서 고정된 database package를 빌드하고 배포한다", () => {
    const dockerfile = text("packages/db/Dockerfile");

    expect(dockerfile).toContain("pnpm install --frozen-lockfile");
    expect(dockerfile).toContain("pnpm --filter @eatbid/db build");
    expect(dockerfile).toContain("pnpm --filter @eatbid/db deploy --prod");
    expect(dockerfile).toContain(
      "COPY --from=build --chown=65532:65532 /runtime",
    );
  });

  test("commit된 migration chain을 포함하고 compile entrypoint를 non-root로 실행한다", () => {
    const dockerfile = text("packages/db/Dockerfile");

    expect(dockerfile).toContain("packages/db/drizzle");
    expect(dockerfile).not.toContain("schema.sql");
    expect(dockerfile).toMatch(/^USER\s+(?!root\b)\S+/m);
    expect(dockerfile).toContain('ENTRYPOINT ["/nodejs/bin/node"]');
    expect(dockerfile).toContain('CMD ["dist/migrate.js"]');
  });
});
