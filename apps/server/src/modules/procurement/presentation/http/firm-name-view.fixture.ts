/** @module 책임: 공개 판정을 다루지 않는 presenter 시험에 다른 업체 이름을 모두 보이는 계정의 판정을 준다(#681). */
import type { FirmNameView } from "../../application/firm-name-disclosure";

export const allNamesShown: FirmNameView = { disclosure: { stateOf: () => "shown" }, includeState: false };
