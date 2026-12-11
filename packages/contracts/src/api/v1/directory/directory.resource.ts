/** @module 책임: 머리 검색이 한 칸에서 찾는 학교·참가제한지역·공고번호 결과 줄의 공개 표현과 묶음별 줄 수 상한을 소유한다(#321, PDR-0028). */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { eligibilityAreaSchema } from "../../../values/eligibility-area";
import { bidRateWireSchema } from "../../../values/rate";

/**
 * 검색 종류다. 업체(`firm`)는 이름 목록 사본(`mart.firm_directory`, ADR 0099)이 생긴 뒤 이 enum에 더한다 — 입력 enum을 넓히는 일은
 * 이미 쓰는 쪽을 깨지 않는다. 학교는 `organization`이라 부른다. 학교는 기관 유형 하나일 뿐이고 결과에는 교육청·공공기관도 섞인다(AGENTS 5).
 */
export const directoryKindSchema = z.enum(["organization", "area", "auction"]).meta({
  id: "DirectoryKind",
  description: "What the head search looks for: purchasing organizations by observed name, eaT participation-restriction areas, or eaT bid numbers.",
});

/** 종류를 고르지 않은 팔레트는 묶음마다 이만큼만 보인다(PDR-0028 결정 1, 기획 §4.2). */
export const maxDirectoryPaletteRows = 3;
/** 종류를 고른 `/search` 화면 한 번에 싣는 줄 상한이다. 넘는 수는 `totalCount`가 말하고 더 좁혀 찾게 한다. */
export const maxDirectoryKindRows = 50;
/** 기관 줄 하나 아래에 붙이는 마감 전 공고 수다. 팔레트는 첫 기관의 두 줄만 보인다(기획 §4.1). */
export const maxDirectoryOpenAuctionsPerOrganization = 3;

/**
 * 검색어는 이름 일부(2자 이상) 또는 공고번호다. 앞뒤 공백은 서버가 걷는다 — 계약에 trim을 두면 portable graph에 transform이 들어간다.
 * 공고명 낱말로는 찾지 않는다(PDR-0028 결정 2).
 */
export const searchDirectoryQuerySchema = z.strictObject({
  q: z.string().min(2).max(64),
  kind: directoryKindSchema.optional(),
}).meta({ id: "SearchDirectoryQuery" });

/**
 * 기관의 마감 전 공고 한 줄이다. 활성 열린 공고 스냅샷에서 읽으며 정체성은 `auctionAttemptId`다. 제목·공고번호는 상세를 아직 따지 않은
 * 공고면 null이고, 마감을 관측하지 못했으면 `closesAt`이 null이다(AGENTS 3).
 */
export const directoryOpenAuctionSchema = z.strictObject({
  auctionAttemptId: positiveBigintTextSchema,
  title: z.string().min(1).max(512).nullable(),
  displayBidNo: z.string().min(1).max(64).nullable(),
  closesAt: instantTextSchema.nullable(),
  floorRate: bidRateWireSchema.nullable(),
}).meta({ id: "DirectoryOpenAuction" });

/**
 * 기관 결과 한 줄이다. 이름은 기관 코드에 매달린 최신 관측 라벨이고 표시용이다(AGENTS 2). `openAuctionCount`는 지금 마감 전 공고
 * 수라 기간이 없다. `학교 위치`는 출처 체계를 정하기 전이라 싣지 않는다(기획 §4.1).
 */
export const directoryOrganizationSchema = z.strictObject({
  organizationId: positiveBigintTextSchema,
  label: z.string().min(1).max(512),
  openAuctionCount: nonNegativeCountSchema,
  openAuctions: z.array(directoryOpenAuctionSchema).max(maxDirectoryOpenAuctionsPerOrganization),
}).meta({ id: "DirectoryOrganization" });

/**
 * 참가제한지역 결과 한 줄이다. `auctionCount`는 묶음의 `window`·`floorRate` 조건으로 센 회차(재공고 포함) 수다. 지역 분석 머리의
 * 공고 수와 같은 조건이라 누르면 같은 수가 열린다(기획 §6, 루트 AGENTS 7).
 */
export const directoryAreaSchema = z.strictObject({
  area: eligibilityAreaSchema,
  auctionCount: nonNegativeCountSchema,
}).meta({ id: "DirectoryArea" });

/**
 * 공고번호로 찾은 회차 한 줄이다. 값은 그 회차의 최신 개정본에서 읽는다. 공고번호 끝자리를 차수로 읽어 관계를 만들지 않는다 —
 * 같은 앞부분의 회차를 나란히 보일 뿐이고 순서는 공고일이다(AGENTS 4).
 */
export const directoryAuctionSchema = z.strictObject({
  auctionAttemptId: positiveBigintTextSchema,
  displayBidNo: z.string().min(1).max(64),
  title: z.string().min(1).max(512),
  organization: z.strictObject({
    organizationId: positiveBigintTextSchema,
    label: z.string().min(1).max(512).nullable(),
  }).nullable(),
  announcedAt: instantTextSchema.nullable(),
  deadlineAt: instantTextSchema.nullable(),
  openedAt: instantTextSchema.nullable(),
}).meta({ id: "DirectoryAuction" });

export const directoryOrganizationGroupSchema = z.strictObject({
  totalCount: nonNegativeCountSchema,
  rows: z.array(directoryOrganizationSchema).max(maxDirectoryKindRows),
}).meta({ id: "DirectoryOrganizationGroup" });

/**
 * 지역 묶음은 수를 센 조건을 함께 싣는다. 창은 지역 분석 기본값과 같은 닫힌 12달이고 하한율 하나다. `roundSummaryBuildId`는 센
 * 회차 요약 발행이며, 발행이 없으면 null이고 그때 수는 모두 0이 아니라 줄째 없다.
 */
export const directoryAreaGroupSchema = z.strictObject({
  totalCount: nonNegativeCountSchema,
  window: z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
  floorRate: bidRateWireSchema,
  roundSummaryBuildId: positiveBigintTextSchema.nullable(),
  rows: z.array(directoryAreaSchema).max(maxDirectoryKindRows),
}).meta({ id: "DirectoryAreaGroup" });

export const directoryAuctionGroupSchema = z.strictObject({
  totalCount: nonNegativeCountSchema,
  rows: z.array(directoryAuctionSchema).max(maxDirectoryKindRows),
}).meta({ id: "DirectoryAuctionGroup" });

export type DirectoryKind = z.infer<typeof directoryKindSchema>;
export type SearchDirectoryQuery = z.output<typeof searchDirectoryQuerySchema>;
export type DirectoryOpenAuction = z.infer<typeof directoryOpenAuctionSchema>;
export type DirectoryOrganization = z.infer<typeof directoryOrganizationSchema>;
export type DirectoryArea = z.infer<typeof directoryAreaSchema>;
export type DirectoryAuction = z.infer<typeof directoryAuctionSchema>;
