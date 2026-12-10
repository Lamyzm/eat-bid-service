import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { compareExtensionVersions, extensionVersionTextSchema } from "../../../atoms/extension-version";
import { extensionCompatibilityV1ResponseSchema, extensionV1Operations } from "./compatibility.operations";

const operation = extensionV1Operations.getExtensionCompatibility;

describe("확장 버전 판정 operation 계약", () => {
  test("공개 registry가 이 operation을 server 소유로 한 번만 갖는다", () => {
    const found = publicHttpOperationRegistry.filter((entry) => entry.operationId === "getExtensionCompatibility");
    expect(found.length).toBe(1);
    expect(found[0]?.implementationOwner).toBe("server");
  });

  test("semantic route에서 versioned 경로와 query가 파생된다", () => {
    expect(operation.openApiPath).toBe("/api/v1/extension/compatibility");
    expect(operation.buildPath({ path: undefined, query: { version: "0.2.0" } })).toBe("/api/v1/extension/compatibility?version=0.2.0");
  });

  test("로그인이 없어도 부르는 판정이라 401·403 응답이 없다", () => {
    expect(operation.problemStatuses).toEqual([400, 500]);
  });

  test("스위치가 꺼진 답은 최소 버전이 null이고 다른 판정 이름은 받지 않는다", () => {
    expect(extensionCompatibilityV1ResponseSchema.parse({ verdict: "supported", minimumVersion: null }).minimumVersion).toBeNull();
    expect(extensionCompatibilityV1ResponseSchema.safeParse({ verdict: "blocked", minimumVersion: "0.2.0" }).success).toBe(false);
  });
});

describe("확장 버전 표기", () => {
  test("크롬 manifest 꼴(정수 1~4개, 앞자리 0 없음)만 받는다", () => {
    for (const good of ["1", "0.1.0", "0.10.3.65535"]) expect(extensionVersionTextSchema.safeParse(good).success, good).toBe(true);
    for (const bad of ["", "v0.1.0", "0.01.0", "1.2.3.4.5", "1..2", "0.1.0-beta", "123456"]) {
      expect(extensionVersionTextSchema.safeParse(bad).success, bad).toBe(false);
    }
  });

  test("비교는 자리마다 숫자로 하고 빠진 자리는 0으로 본다", () => {
    expect(compareExtensionVersions("0.9.0", "0.10.0")).toBeLessThan(0);
    expect(compareExtensionVersions("0.2", "0.2.0.0")).toBe(0);
    expect(compareExtensionVersions("1.0.1", "1.0")).toBeGreaterThan(0);
  });
});
