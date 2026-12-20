/** @module 책임: 결과 '확인함' 커서 record를 공개 V1 응답으로 직렬화하는 순수 presenter다. */
import type { MyResultSeenCursorV1Response } from "@eatbid/contracts";

import { instantText } from "../../../../platform/http/wire";
import type { ResultSeenCursorRecord } from "../../application/result-seen-cursor-repository";

/** 응답은 저장된 커서 시각 하나다. 커서가 바뀐 시각은 진단용 내부 사실이라 싣지 않는다. */
export function toMyResultSeenCursorResponse(record: ResultSeenCursorRecord): MyResultSeenCursorV1Response {
  return { seenThrough: instantText(record.seenThrough) };
}
