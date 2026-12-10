/**
 * @module 책임: 브라우저 확장이 자기 버전을 서버에 물어 계속 써도 되는지 답받는 operation의 semantic route·query·응답 schema를 소유한다.
 */
import { z } from "zod";

import { extensionVersionTextSchema } from "../../../atoms/extension-version";
import { problemDetailsSchema } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";

export const extensionCompatibilityQuerySchema = z.strictObject({
  version: extensionVersionTextSchema,
}).meta({ id: "ExtensionCompatibilityQuery" });

/**
 * `update-required`면 확장은 다른 요청을 보내지 않고 업데이트 안내만 보인다. 판정은 서버가 한다 — 최소 버전을 운영 설정 하나로
 * 바꿔 이미 깔린 옛 확장을 멈추는 것이 이 operation의 목적이라(#488), 확장 안에 기준을 두면 그 확장을 고쳐 배포하기 전에는 막을 수
 * 없다. `minimumVersion`이 null이면 스위치가 꺼져 있어 모든 버전이 `supported`다.
 */
export const extensionCompatibilityV1ResponseSchema = z.strictObject({
  verdict: z.enum(["supported", "update-required"]),
  minimumVersion: extensionVersionTextSchema.nullable(),
}).meta({ id: "ExtensionCompatibilityV1Response" });

/**
 * 로그인 없이 부른다. 세션이 풀린 옛 확장도 막혀야 하고, 답에는 버전 기준 말고 아무 개인 정보가 없다. 확장은 이 답을 못 받으면(옛
 * 서버의 404, 끊김) 막지 않는다 — 서버가 아플 때 확장까지 잠그면 장애가 둘이 된다.
 */
export const extensionV1Operations = {
  getExtensionCompatibility: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "extension", segments: ["compatibility"] },
    operationId: "getExtensionCompatibility",
    implementationOwner: "server",
    summary: "브라우저 확장 버전이 서버가 정한 최소 버전 이상인지 답한다. 미만이면 확장은 값을 묻지 않고 업데이트를 안내한다.",
    tags: ["브라우저 확장"],
    pathSchema: z.undefined(),
    querySchema: extensionCompatibilityQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "판정 성공. 스위치가 꺼져 있으면 늘 supported다", schema: extensionCompatibilityV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "버전 표기가 크롬 manifest 형식이 아님", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
    },
  }),
} as const;

export const extensionV1OperationRegistry = createOperationRegistry([
  extensionV1Operations.getExtensionCompatibility,
] as const);

export type ExtensionCompatibilityQuery = z.infer<typeof extensionCompatibilityQuerySchema>;
export type ExtensionCompatibilityV1Response = z.infer<typeof extensionCompatibilityV1ResponseSchema>;
