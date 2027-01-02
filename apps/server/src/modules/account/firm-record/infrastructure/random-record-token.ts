/** @module 책임: 추측할 수 없는 투찰 기록 링크 값을 운영체제 난수로 만든다(ADR 0163). */
import { randomBytes } from "node:crypto";
import { firmRecordLinkCharacters, firmRecordTokenLength } from "@eatbid/contracts";

/** 글자가 32개라 난수 한 바이트의 아래 다섯 비트가 글자 하나가 되고 어느 글자도 더 자주 나오지 않는다. */
export const randomRecordToken = (): string =>
  Array.from(randomBytes(firmRecordTokenLength), (byte) => firmRecordLinkCharacters[byte % firmRecordLinkCharacters.length]).join("");
