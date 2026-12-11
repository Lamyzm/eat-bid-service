/** @module 책임: 머리 검색 응답 봉투 — 물은 검색어와 기준 시각, 종류마다의 결과 묶음 — 의 공개 V1 계약을 소유한다. */
import { z } from "zod";

import { instantTextSchema } from "../../../atoms/instant";
import {
  directoryAreaGroupSchema,
  directoryAuctionGroupSchema,
  directoryKindSchema,
  directoryOrganizationGroupSchema,
} from "./directory.resource";

/**
 * 종류를 고르지 않으면 세 묶음을 모두 싣고, 고르면 그 묶음만 싣고 나머지는 null이다. null은 "0건"이 아니라 "묻지 않았다"다.
 * `query.q`는 서버가 앞뒤 공백을 걷은 뒤의 검색어다 — 화면의 `결과 없음`이 찾은 낱말을 그대로 보인다.
 */
export const searchDirectoryV1ResponseSchema = z.strictObject({
  query: z.strictObject({
    q: z.string().min(1).max(64),
    kind: directoryKindSchema.nullable(),
  }),
  asOf: instantTextSchema,
  organizations: directoryOrganizationGroupSchema.nullable(),
  areas: directoryAreaGroupSchema.nullable(),
  auctions: directoryAuctionGroupSchema.nullable(),
}).meta({ id: "EatbidApiV1SearchDirectory" });

export type SearchDirectoryV1Response = z.infer<typeof searchDirectoryV1ResponseSchema>;
