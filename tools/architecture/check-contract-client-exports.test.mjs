import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { inspectContractClientExports } from "./check-contract-client-exports.mjs";

function inspect(files) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-contract-client-"));
  try {
    for (const [relativePath, content] of Object.entries(files)) {
      const target = path.join(root, relativePath);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, content, "utf8");
    }
    return inspectContractClientExports({ repoRoot: root });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const packageJson = JSON.stringify({
  exports: {
    "./atoms/code-scheme-names": {
      types: "./src/atoms/code-scheme-names.ts",
      import: "./src/atoms/code-scheme-names.ts",
      default: "./src/atoms/code-scheme-names.ts",
    },
    "./values/cache-tag": {
      types: "./src/values/cache-tag.ts",
      import: "./src/values/cache-tag.ts",
      default: "./src/values/cache-tag.ts",
    },
    "./api": {
      types: "./src/api/index.ts",
      import: "./src/api/index.ts",
      default: "./src/api/index.ts",
    },
    "./api/internal": {
      types: "./src/api/internal/index.ts",
      import: "./src/api/internal/index.ts",
      default: "./src/api/internal/index.ts",
    },
    "./api/v1/analysis": {
      types: "./src/api/v1/analysis/index.ts",
      import: "./src/api/v1/analysis/index.ts",
      default: "./src/api/v1/analysis/index.ts",
    },
    "./api/v1/auctions": {
      types: "./src/api/v1/auctions/index.ts",
      import: "./src/api/v1/auctions/index.ts",
      default: "./src/api/v1/auctions/index.ts",
    },
    "./api/v1/eligibility-areas": {
      types: "./src/api/v1/eligibility-areas/index.ts",
      import: "./src/api/v1/eligibility-areas/index.ts",
      default: "./src/api/v1/eligibility-areas/index.ts",
    },
    "./api/v1/firm-records": {
      types: "./src/api/v1/firm-records/index.ts",
      import: "./src/api/v1/firm-records/index.ts",
      default: "./src/api/v1/firm-records/index.ts",
    },
    "./api/v1/intake": {
      types: "./src/api/v1/intake/index.ts",
      import: "./src/api/v1/intake/index.ts",
      default: "./src/api/v1/intake/index.ts",
    },
    "./api/v1/me": {
      types: "./src/api/v1/me/index.ts",
      import: "./src/api/v1/me/index.ts",
      default: "./src/api/v1/me/index.ts",
    },
    "./api/v1/operator": {
      types: "./src/api/v1/operator/index.ts",
      import: "./src/api/v1/operator/index.ts",
      default: "./src/api/v1/operator/index.ts",
    },
    "./api/v1/organizations": {
      types: "./src/api/v1/organizations/index.ts",
      import: "./src/api/v1/organizations/index.ts",
      default: "./src/api/v1/organizations/index.ts",
    },
    "./api/v1/session": {
      types: "./src/api/v1/session/index.ts",
      import: "./src/api/v1/session/index.ts",
      default: "./src/api/v1/session/index.ts",
    },
    "./api/v1/win-rate-distribution": {
      types: "./src/api/v1/win-rate-distribution/index.ts",
      import: "./src/api/v1/win-rate-distribution/index.ts",
      default: "./src/api/v1/win-rate-distribution/index.ts",
    },
  },
});

test("browser-safe 공고 subpath는 source ESM graph만 공개한다", () => {
  const findings = inspect({
    "packages/contracts/package.json": packageJson,
    "packages/contracts/src/api/index.ts": "export { defineOperation } from './operation';\n",
    "packages/contracts/src/api/operation.ts": "export const defineOperation = () => undefined;\n",
    "packages/contracts/src/api/v1/auctions/index.ts": "export { schema } from './schema';\n",
    "packages/contracts/src/api/v1/auctions/schema.ts": "import { z } from 'zod'; export const schema = z.string();\n",
    "packages/contracts/src/api/v1/organizations/index.ts": "export { attempts } from './attempts';\n",
    "packages/contracts/src/api/v1/organizations/attempts.ts": "import { z } from 'zod'; export const attempts = z.array(z.string());\n",
    "apps/web/next.config.ts": "export default { transpilePackages: ['@eatbid/contracts'] };\n",
    "apps/web/src/page.ts": "import { schema } from '@eatbid/contracts/api/v1/auctions'; void schema;\n",
  });

  assert.deepEqual(findings, []);
});

test("CommonJS 배포 패키지의 source export는 중첩 ESM 경계를 요구한다", () => {
  const findings = inspect({
    "packages/contracts/package.json": JSON.stringify({
      type: "commonjs",
      exports: JSON.parse(packageJson).exports,
    }),
    "packages/contracts/src/api/index.ts": "export const protocol = {};\n",
    "packages/contracts/src/api/v1/auctions/index.ts": "export const operation = {};\n",
    "apps/web/next.config.ts": "export default { transpilePackages: ['@eatbid/contracts'] };\n",
  });

  assert.ok(findings.some((finding) => finding.rule === "client-source-module-boundary"));
});

test("범용 api subpath의 dist와 server-only 전이 의존도 거부한다", () => {
  const findings = inspect({
    "packages/contracts/package.json": JSON.stringify({
      exports: {
        "./atoms/code-scheme-names": {
          types: "./src/atoms/code-scheme-names.ts",
          import: "./src/atoms/code-scheme-names.ts",
          default: "./src/atoms/code-scheme-names.ts",
        },
        "./values/cache-tag": {
          types: "./src/values/cache-tag.ts",
          import: "./src/values/cache-tag.ts",
          default: "./src/values/cache-tag.ts",
        },
        "./api": {
          types: "./dist/api/index.d.ts",
          import: "./dist/api/index.js",
          default: "./dist/api/index.js",
        },
        "./api/internal": {
          types: "./src/api/internal/index.ts",
          import: "./src/api/internal/index.ts",
          default: "./src/api/internal/index.ts",
        },
        "./api/v1/analysis": {
          types: "./src/api/v1/analysis/index.ts",
          import: "./src/api/v1/analysis/index.ts",
          default: "./src/api/v1/analysis/index.ts",
        },
        "./api/v1/auctions": {
          types: "./src/api/v1/auctions/index.ts",
          import: "./src/api/v1/auctions/index.ts",
          default: "./src/api/v1/auctions/index.ts",
        },
        "./api/v1/eligibility-areas": {
          types: "./src/api/v1/eligibility-areas/index.ts",
          import: "./src/api/v1/eligibility-areas/index.ts",
          default: "./src/api/v1/eligibility-areas/index.ts",
        },
        "./api/v1/firm-records": {
          types: "./src/api/v1/firm-records/index.ts",
          import: "./src/api/v1/firm-records/index.ts",
          default: "./src/api/v1/firm-records/index.ts",
        },
        "./api/v1/intake": {
          types: "./src/api/v1/intake/index.ts",
          import: "./src/api/v1/intake/index.ts",
          default: "./src/api/v1/intake/index.ts",
        },
        "./api/v1/me": {
          types: "./src/api/v1/me/index.ts",
          import: "./src/api/v1/me/index.ts",
          default: "./src/api/v1/me/index.ts",
        },
        "./api/v1/operator": {
          types: "./src/api/v1/operator/index.ts",
          import: "./src/api/v1/operator/index.ts",
          default: "./src/api/v1/operator/index.ts",
        },
        "./api/v1/organizations": {
          types: "./src/api/v1/organizations/index.ts",
          import: "./src/api/v1/organizations/index.ts",
          default: "./src/api/v1/organizations/index.ts",
        },
        "./api/v1/session": {
          types: "./src/api/v1/session/index.ts",
          import: "./src/api/v1/session/index.ts",
          default: "./src/api/v1/session/index.ts",
        },
        "./api/v1/win-rate-distribution": {
          types: "./src/api/v1/win-rate-distribution/index.ts",
          import: "./src/api/v1/win-rate-distribution/index.ts",
          default: "./src/api/v1/win-rate-distribution/index.ts",
        },
      },
    }),
    "packages/contracts/src/api/index.ts": "import 'server-only'; export const protocol = {};\n",
    "packages/contracts/src/api/v1/auctions/index.ts": "export const operation = {};\n",
    "apps/web/next.config.ts": "export default { transpilePackages: ['@eatbid/contracts'] };\n",
  });

  assert.deepEqual(new Set(findings.map((finding) => finding.rule)), new Set([
    "client-export-dist-target",
    "client-export-forbidden-import",
  ]));
});

test("client subpath의 dist·domain·ingestion·server-only 전이 의존을 거부한다", () => {
  const findings = inspect({
    "packages/contracts/package.json": JSON.stringify({
      exports: {
        "./atoms/code-scheme-names": {
          types: "./src/atoms/code-scheme-names.ts",
          import: "./src/atoms/code-scheme-names.ts",
          default: "./src/atoms/code-scheme-names.ts",
        },
        "./values/cache-tag": {
          types: "./src/values/cache-tag.ts",
          import: "./src/values/cache-tag.ts",
          default: "./src/values/cache-tag.ts",
        },
        "./api": {
          types: "./src/api/index.ts",
          import: "./src/api/index.ts",
          default: "./src/api/index.ts",
        },
        "./api/internal": {
          types: "./src/api/internal/index.ts",
          import: "./src/api/internal/index.ts",
          default: "./src/api/internal/index.ts",
        },
        "./api/v1/analysis": {
          types: "./src/api/v1/analysis/index.ts",
          import: "./src/api/v1/analysis/index.ts",
          default: "./src/api/v1/analysis/index.ts",
        },
        "./api/v1/auctions": {
          types: "./dist/api/v1/auctions/index.d.ts",
          import: "./dist/api/v1/auctions/index.js",
          default: "./dist/api/v1/auctions/index.js",
        },
        "./api/v1/eligibility-areas": {
          types: "./src/api/v1/eligibility-areas/index.ts",
          import: "./src/api/v1/eligibility-areas/index.ts",
          default: "./src/api/v1/eligibility-areas/index.ts",
        },
        "./api/v1/firm-records": {
          types: "./src/api/v1/firm-records/index.ts",
          import: "./src/api/v1/firm-records/index.ts",
          default: "./src/api/v1/firm-records/index.ts",
        },
        "./api/v1/intake": {
          types: "./src/api/v1/intake/index.ts",
          import: "./src/api/v1/intake/index.ts",
          default: "./src/api/v1/intake/index.ts",
        },
        "./api/v1/me": {
          types: "./src/api/v1/me/index.ts",
          import: "./src/api/v1/me/index.ts",
          default: "./src/api/v1/me/index.ts",
        },
        "./api/v1/operator": {
          types: "./src/api/v1/operator/index.ts",
          import: "./src/api/v1/operator/index.ts",
          default: "./src/api/v1/operator/index.ts",
        },
        "./api/v1/organizations": {
          types: "./src/api/v1/organizations/index.ts",
          import: "./src/api/v1/organizations/index.ts",
          default: "./src/api/v1/organizations/index.ts",
        },
        "./api/v1/session": {
          types: "./src/api/v1/session/index.ts",
          import: "./src/api/v1/session/index.ts",
          default: "./src/api/v1/session/index.ts",
        },
        "./api/v1/win-rate-distribution": {
          types: "./src/api/v1/win-rate-distribution/index.ts",
          import: "./src/api/v1/win-rate-distribution/index.ts",
          default: "./src/api/v1/win-rate-distribution/index.ts",
        },
      },
    }),
    "packages/contracts/src/api/index.ts": "export const protocol = {};\n",
    "packages/contracts/src/api/v1/auctions/index.ts": [
      "import '@eatbid/domain';",
      "export * from '../../../../ingestion/v1/normalized-auction';",
      "import 'server-only';",
    ].join("\n"),
    "packages/contracts/src/ingestion/v1/normalized-auction.ts": "export const value = 1;\n",
    "apps/web/next.config.ts": "export default { transpilePackages: [] };\n",
  });

  assert.deepEqual(new Set(findings.map((finding) => finding.rule)), new Set([
    "client-export-dist-target",
    "client-export-forbidden-import",
    "contracts-transpile-missing",
  ]));
});

test("Web source의 contracts package root import를 거부한다", () => {
  const findings = inspect({
    "packages/contracts/package.json": packageJson,
    "packages/contracts/src/api/index.ts": "export const protocol = {};\n",
    "packages/contracts/src/api/v1/auctions/index.ts": "export const operation = {};\n",
    "apps/web/next.config.ts": "export default { transpilePackages: ['@eatbid/contracts'] };\n",
    "apps/web/src/page.ts": "import { auctionV1Operations } from '@eatbid/contracts'; void auctionV1Operations;\n",
  });

  assert.ok(findings.some((finding) => finding.rule === "web-contract-root-import"));
});
