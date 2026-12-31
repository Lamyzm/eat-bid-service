/**
 * @module 책임: 운영자가 계정을 지역과 품목 자리에 넣고 뺄 때 주고받는 자리, 같은 자리의 다른 계정, 바꾼 기록, 고를 수 있는 지역과 명령의 공개 표현을
 * 소유한다(ADR 0152).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { AUCTION_ITEM_ATOMS, auctionItemAtomSchema } from "../../../values/auction-item";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../values/eligibility-area";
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

export type OperatorSeatAccount = z.infer<typeof operatorSeatAccountSchema>;
export type OperatorAccountSeat = z.infer<typeof operatorAccountSeatSchema>;
export type OperatorAccountSeatChange = z.infer<typeof operatorAccountSeatChangeSchema>;
export type AddOperatorAccountSeatsCommand = z.infer<typeof addOperatorAccountSeatsCommandSchema>;
export type OperatorSeatAreaGroup = z.infer<typeof operatorSeatAreaGroupSchema>;
export type OperatorOccupiedSeat = z.infer<typeof operatorOccupiedSeatSchema>;
