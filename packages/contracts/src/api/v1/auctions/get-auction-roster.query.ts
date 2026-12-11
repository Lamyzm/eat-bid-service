/** @module 책임: 회차 명단을 특정 revision으로 고정하는 공개 조회 입력을 검증한다. */
import { z } from "zod";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { firmNameStateInclude, includeListSchema } from "../../../values/firm-name-state";

// revision을 지정하면 이후 원본 재관측이 생겨도 그 명단을 읽는다. 미지정은 현행 공고 조회와 같은 최신 revision이다.
export const auctionRosterQuerySchema = z.strictObject({
  revisionId: positiveBigintTextSchema.optional(),
  // 업체 이름 상태 칸을 싣는다(#681). 이 값을 모르는 옛 server는 400을 내므로 web은 server가 먼저 배포된 뒤에 보낸다.
  include: includeListSchema([firmNameStateInclude]).optional(),
}).default({});
