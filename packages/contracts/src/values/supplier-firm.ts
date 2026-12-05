/** @module 책임: eaT 참여 업체 하나를 공개 응답에서 가리키는 참조(숫자 id·관측 이름·관측 사업자번호)의 형태를 소유한다. */
import { z } from "zod";

import { observedBusinessNumberTextSchema } from "../atoms/business-number";
import { positiveBigintTextSchema } from "../atoms/identifier";

/**
 * 정체성은 `supplierPartyId` 하나다(AGENTS 2). 이름과 번호는 사람이 업체를 알아보는 관측일 뿐 조인 키가 아니다. 이름은
 * `canonical_name`이 비어 있어 eaT 명단에서 가장 최근에 관측한 업체명이며, 명단에 이름이 없던 업체는 null이다.
 */
export const supplierFirmSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  supplierLabel: z.string().min(1).max(200).nullable(),
  businessNumber: observedBusinessNumberTextSchema.nullable(),
}).meta({
  id: "SupplierFirm",
  description: "One eaT supplier party: numeric identity plus its latest observed roster name and observed business number.",
});

export type SupplierFirm = z.infer<typeof supplierFirmSchema>;
