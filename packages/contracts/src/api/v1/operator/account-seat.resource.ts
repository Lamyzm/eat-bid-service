/**
 * @module 책임: 운영자가 계정을 지역과 품목 자리에 넣고 뺄 때 주고받는 자리, 같은 자리의 다른 계정, 바꾼 기록, 고를 수 있는 지역과 명령의 공개 표현을
 * 소유한다(ADR 0152).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { AUCTION_ITEM_ATOMS, auctionItemAtomSchema } from "../../../values/auction-item";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { operatorCustomerNameSchema } from "./customer.resource";

/** 계정 하나가 들 수 있는 자리의 끝이다. 고를 수 있는 지역과 품목의 모든 짝이라 고르기를 막는 상한이 아니다. */
export const maxAccountSeats = maxEligibilityAreaSelection * AUCTION_ITEM_ATOMS.length;
/** 한 응답이 싣는 바꾼 기록의 상한이다. 새것부터 싣고, 넘친 옛 기록이 있으면 `changesTruncated`로 알린다. */
export const maxAccountSeatChanges = 200;
/** 자리 하나에 싣는 계정의 상한이다. 기본은 계정 하나라 닿을 수가 아니다. 넘으면 응답이 통째로 거절되므로 넉넉히 둔다. */
export const maxSeatAccounts = 1_000;

/** 자리에 든 계정 하나다. `accountSeatId`로 이 계정을 이 자리에서 뺀다. `active`는 지금 이용권이 살아 있는지다 — 이용권이 끝난 계정도 운영자가 빼기 전까지 자리에 남는다(결정 6). */
export const operatorSeatAccountSchema = z.strictObject({
  accountSeatId: positiveBigintTextSchema,
  workspaceId: positiveBigintTextSchema,
  name: operatorCustomerNameSchema,
  active: z.boolean(),
  addedAt: instantTextSchema,
}).meta({ id: "OperatorSeatAccount" });

/** 계정이 지금 든 자리 하나다. `otherAccounts`는 같은 지역과 품목에 든 다른 계정이고, 비어 있으면 이 계정뿐이다. */
export const operatorAccountSeatSchema = z.strictObject({
  accountSeatId: positiveBigintTextSchema,
  area: eligibilityAreaSchema,
  item: auctionItemAtomSchema,
  addedAt: instantTextSchema,
  addedByPrincipalId: positiveBigintTextSchema,
  otherAccounts: z.array(operatorSeatAccountSchema).max(maxSeatAccounts),
}).meta({ id: "OperatorAccountSeat" });

/** 자리에 넣거나 뺀 일 하나다. */
export const operatorAccountSeatChangeSchema = z.strictObject({
  kind: z.enum(["added", "removed"]),
  area: eligibilityAreaSchema,
  item: auctionItemAtomSchema,
  changedAt: instantTextSchema,
  actorPrincipalId: positiveBigintTextSchema,
}).meta({ id: "OperatorAccountSeatChange" });

/** 계정 하나의 자리다. 다른 계정의 이름이 들어 있어 고객용 응답에는 싣지 않는다(결정 7). */
export const operatorAccountSeatsSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  // 지역 코드 순, 같은 지역 안에서는 품목 순이다.
  seats: z.array(operatorAccountSeatSchema).max(maxAccountSeats),
  // 새것부터다.
  changes: z.array(operatorAccountSeatChangeSchema).max(maxAccountSeatChanges),
  changesTruncated: z.boolean(),
  asOf: instantTextSchema,
}).meta({ id: "OperatorAccountSeats" });

/**
 * 고른 지역과 고른 품목의 모든 짝에 계정을 넣는다. 이미 든 자리는 그대로 두고, 다른 계정이 든 자리에도 넣는다(결정 3). 자리로 고를 수 없는 지역이
 * 하나라도 있으면 아무것도 넣지 않고 400이다. 행위자는 세션에서 온다.
 */
export const addOperatorAccountSeatsCommandSchema = z.strictObject({
  areaCodeValueIds: z.array(positiveBigintTextSchema).min(1).max(maxEligibilityAreaSelection),
  items: z.array(auctionItemAtomSchema).min(1).max(AUCTION_ITEM_ATOMS.length),
}).meta({ id: "AddOperatorAccountSeatsCommand" });

/**
 * 시도 하나에서 자리로 고를 수 있는 지역이다. 시도 하나가 한 자리면 `areas`는 그 시도 `전체` 하나이고, 시군구로 나누는 도면 시군구들이다(결정 4).
 * 광주는 전남광주 묶음에 들지 않고 `광주/전체` 하나로 따로 나온다.
 * `sido`는 묶음의 이름이 될 그 시도 `전체` 코드다.
 */
export const operatorSeatAreaGroupSchema = z.strictObject({
  sido: eligibilityAreaSchema,
  areas: z.array(eligibilityAreaSchema).min(1).max(maxEligibilityAreaSelection),
}).meta({ id: "OperatorSeatAreaGroup" });

/** 지금 계정이 하나라도 든 자리다. */
export const operatorOccupiedSeatSchema = z.strictObject({
  areaCodeValueId: positiveBigintTextSchema,
  item: auctionItemAtomSchema,
  accounts: z.array(operatorSeatAccountSchema).min(1).max(maxSeatAccounts),
}).meta({ id: "OperatorOccupiedSeat" });

/**
 * 자리 지역이 드는 시도 `전체`로 열린 공고의 수다. 이 공고는 그 시도의 모든 자리에 열리므로 같은 시도의 자리에는 같은 수가 실린다. `area`는 그 `전체`
 * 코드이고, 광주 자리에는 전남광주 `전체`가 온다. 자리 하나를 덮는 `전체` 코드가 둘이면 공고가 많은 코드의 것이다. 한 공고에 둘이 함께 적히기 때문이다.
 */
export const operatorSeatWholeSidoSchema = z.strictObject({
  area: eligibilityAreaSchema,
  auctionCount: nonNegativeCountSchema,
}).meta({ id: "OperatorSeatWholeSido" });

/**
 * 자리 지역마다 최근 12달에 개찰한 공고 수다. 요청 때 세지 않고 참가제한지역 mart가 기간마다 미리 센 값에서 고른다. `areas`는 고를 수 있는 지역을 모두
 * 싣는다.
 *
 * 시군구 자리의 `auctionCount`는 그 시군구가 적힌 공고의 수다. 도 `전체`로 열린 공고는 여기에 더하지 않고 `wholeSido`에 따로 싣는다. 합치면 도의 모든
 * 자리에 같은 큰 수가 더해져 시군구끼리의 차이가 묻히고, 시군구와 도 `전체`를 함께 적은 공고를 두 번 센다. `wholeSido`가 null이면 그 자리에 따로 열리는
 * 시도 `전체`가 없다는 뜻이다. 시도 하나가 자리인 곳의 자기 `전체`는 `auctionCount`를 고르는 코드에 들므로 대개 null이고, 그런 곳 가운데 광주에만 전남광주
 * `전체`가 따로 온다.
 *
 * 시도 하나가 자리인 곳은 그 자리에 드는 코드 가운데 공고가 가장 많은 코드의 수다. 한 공고가 시도 `전체`와 구에 함께 열려 더하면 같은 공고를 여러 번
 * 세기 때문이다. 그래서 실제보다 조금 적을 수 있고 많지는 않다.
 *
 * `wholeSido`는 `include=whole-sido`로 물은 요청에만 싣는다. 배포가 겹치는 동안의 옛 화면은 이 key를 모르는 strict schema로 읽는다.
 */
export const operatorSeatAuctionCountsSchema = z.strictObject({
  period: z.strictObject({ fromKst: kstDateTextSchema, throughKst: kstDateTextSchema }),
  lineage: martBuildLineageSchema,
  areas: z.array(z.strictObject({
    areaCodeValueId: positiveBigintTextSchema,
    auctionCount: nonNegativeCountSchema,
    wholeSido: operatorSeatWholeSidoSchema.nullable().optional(),
  })).max(maxEligibilityAreaSelection),
}).meta({ id: "OperatorSeatAuctionCounts" });

export type OperatorSeatAccount = z.infer<typeof operatorSeatAccountSchema>;
export type OperatorAccountSeat = z.infer<typeof operatorAccountSeatSchema>;
export type OperatorAccountSeatChange = z.infer<typeof operatorAccountSeatChangeSchema>;
export type AddOperatorAccountSeatsCommand = z.infer<typeof addOperatorAccountSeatsCommandSchema>;
export type OperatorSeatAreaGroup = z.infer<typeof operatorSeatAreaGroupSchema>;
export type OperatorOccupiedSeat = z.infer<typeof operatorOccupiedSeatSchema>;
export type OperatorSeatAuctionCounts = z.infer<typeof operatorSeatAuctionCountsSchema>;
