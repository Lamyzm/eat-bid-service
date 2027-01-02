/**
 * @module 책임: 업체 전화번호를 출처마다 한 칸씩 읽고, 적고, 지우고, 전화에 쓸 번호를 고르는 공개 표현을 소유한다(ADR 0160).
 *
 * 운영자에게만 열린다. 번호는 주소에 싣지 않는다.
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { phoneNumberTextSchema } from "../../../atoms/phone-number";
import { maxOperatorListedFirms } from "./firm-list.resource";

/** 번호를 얻은 곳을 직접 적을 때의 글자 수 상한이다. DB check(`operator_firm_phone_source_text_when_other`)와 같은 값이다. */
export const operatorFirmPhoneSourceTextMaxLength = 40;

/**
 * 공개 자료에서 서버 쪽이 넣는 출처다. 운영자는 고르거나 지우기만 한다. 서버도 이 목록으로 지운 칸을 남겨, 지운 번호가 다시 들어오지 않게 한다.
 * `procurement-registry` 조달청 등록 정보, `food-sales-permit` 인허가 공개 자료(집단급식소 식품판매업)다.
 */
export const operatorFirmPhoneFetchedSources = ["procurement-registry", "food-sales-permit"] as const;

/**
 * 칸의 이름이다. DB check(`operator_firm_phone_source_known`, `operator_call_phone_source_known`)와 같은 목록이고, 더할 때는 함께 고친다. 배열의
 * 차례가 응답에서 칸이 서는 차례다. 서버가 넣는 출처 다음은 `bizno` 비즈노, `naver-map` 네이버 지도, `kakao-map` 카카오맵, `website` 업체 홈페이지,
 * `web-search` 인터넷 검색, `other` 직접 적은 곳이다.
 */
export const operatorFirmPhoneSourceKindSchema = z
  .enum([...operatorFirmPhoneFetchedSources, "bizno", "naver-map", "kakao-map", "website", "web-search", "other"])
  .meta({ id: "OperatorFirmPhoneSourceKind" });

// 운영자가 적는 명령은 이 갈래를 받지 않는다. 나머지는 운영자가 열어 보고 적는다.
const fetchedSourceSchema = z.strictObject({ kind: z.enum(operatorFirmPhoneFetchedSources) });
const openedSourceSchema = z.strictObject({ kind: z.enum(["bizno", "naver-map", "kakao-map", "website", "web-search"]) });
const writtenSourceSchema = z.strictObject({
  kind: z.literal("other"),
  text: z.string().trim().min(1).max(operatorFirmPhoneSourceTextMaxLength),
});

/** 업체 전화번호를 어디서 얻었는지다. 상대가 물으면 답해야 해서 번호와 함께 남긴다. 고를 것이 없을 때만 `other`로 직접 적는다. */
export const operatorFirmPhoneSourceSchema = z
  .discriminatedUnion("kind", [fetchedSourceSchema, openedSourceSchema, writtenSourceSchema])
  .meta({ id: "OperatorFirmPhoneSource" });

/**
 * 번호를 지운 까닭이다. `wrong-number` 통화해 보니 틀린 번호, `refused` 전화를 거절한 업체, `removed` 서버가 넣은 번호를 운영자가 지운 것이다.
 * 지운 칸에는 서버가 번호를 다시 넣지 않는다.
 */
export const operatorFirmPhoneClearedReasonSchema = z.enum(["wrong-number", "refused", "removed"])
  .meta({ id: "OperatorFirmPhoneClearedReason" });

/** 출처 한 칸이다. 번호를 찾아본 적이 없는 출처는 칸이 오지 않는다. 지운 번호는 돌려주지 않는다. */
export const operatorFirmPhoneEntrySchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("saved"),
    source: operatorFirmPhoneSourceSchema,
    phoneNumber: phoneNumberTextSchema,
    // 그 번호가 맞는 것을 마지막으로 확인한 날(KST)이다. 확인한 날을 적기 전의 번호는 null이다.
    confirmedOn: kstDateTextSchema.nullable(),
    // 전화에 쓰는 번호다. 업체마다 많아야 하나다.
    chosen: z.boolean(),
    updatedAt: instantTextSchema,
  }),
  z.strictObject({
    state: z.literal("cleared"),
    source: operatorFirmPhoneSourceSchema,
    reason: operatorFirmPhoneClearedReasonSchema,
    updatedAt: instantTextSchema,
  }),
]).meta({ id: "OperatorFirmPhoneEntry" });

/** 업체 한 곳의 칸 전부다. 읽기와 쓰기가 같은 꼴을 돌려준다. 화면은 쓴 뒤의 칸을 보고 저장됐는지 안다. */
export const operatorFirmPhonesSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  phones: z.array(operatorFirmPhoneEntrySchema).max(operatorFirmPhoneSourceKindSchema.options.length),
}).meta({ id: "OperatorFirmPhones" });

/**
 * 운영자가 찾은 번호를 그 출처의 칸에 적는다. 화면은 사람이 적은 표기를 `phoneNumberInputSchema`로 맞춘 뒤 보낸다. 뒷자리를 가린 번호는 이 형식에
 * 맞지 않아 저장되지 않는다. 확인한 날은 저장한 날(KST)로 서버가 적는다.
 */
export const saveOperatorFirmPhoneCommandSchema = z.strictObject({
  phoneNumber: phoneNumberTextSchema,
  source: z.discriminatedUnion("kind", [openedSourceSchema, writtenSourceSchema]),
}).meta({ id: "SaveOperatorFirmPhoneCommand" });

/** 전화에 쓸 번호를 칸으로 고른다. 번호가 없는 칸은 고르지 않고 지금 칸을 돌려준다. */
export const chooseOperatorFirmPhoneCommandSchema = z.strictObject({
  source: operatorFirmPhoneSourceKindSchema,
}).meta({ id: "ChooseOperatorFirmPhoneCommand" });

/**
 * 화면에 보이던 그 칸의 `updatedAt`이다. 칸이 없던 화면은 `none`을 보낸다. 그사이 다른 운영자가 그 칸을 바꿨으면 쓰지 않고 지금 칸을 돌려준다.
 */
export const operatorFirmPhoneEntrySeenQuerySchema = z.strictObject({
  seen: z.union([instantTextSchema, z.literal("none")]),
}).meta({ id: "OperatorFirmPhoneEntrySeenQuery" });

/**
 * 전화번호가 하나라도 적혀 있는 업체들이다. 목록에서 표시하고 거르는 데만 쓰므로 번호와 출처는 싣지 않는다. 전화하지 않을 업체의 번호는 저장하지 않아
 * 따로 빼지 않는다.
 */
export const operatorFirmPhoneHoldersSchema = z.strictObject({
  supplierPartyIds: z.array(positiveBigintTextSchema).max(maxOperatorListedFirms),
}).meta({ id: "OperatorFirmPhoneHolders" });

export type OperatorFirmPhoneHoldersV1Response = z.infer<typeof operatorFirmPhoneHoldersSchema>;
export type OperatorFirmPhoneSourceKind = z.infer<typeof operatorFirmPhoneSourceKindSchema>;
export type OperatorFirmPhoneSource = z.infer<typeof operatorFirmPhoneSourceSchema>;
export type OperatorFirmPhoneClearedReason = z.infer<typeof operatorFirmPhoneClearedReasonSchema>;
export type OperatorFirmPhoneEntry = z.infer<typeof operatorFirmPhoneEntrySchema>;
export type SaveOperatorFirmPhoneCommand = z.infer<typeof saveOperatorFirmPhoneCommandSchema>;
export type ChooseOperatorFirmPhoneCommand = z.infer<typeof chooseOperatorFirmPhoneCommandSchema>;
export type OperatorFirmPhoneEntrySeenQuery = z.infer<typeof operatorFirmPhoneEntrySeenQuerySchema>;
