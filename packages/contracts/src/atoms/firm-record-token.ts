/** @module 책임: 로그인 없이 여는 투찰 기록 링크의 값 꼴을 소유한다(ADR 0163). 서버가 만드는 값과 화면이 주소에서 받는 값이 이 꼴 하나를 본다. */
import { z } from "zod";

/**
 * 글자 32개 가운데 26개라 130비트다. 소문자와 숫자만 쓰는 까닭은 메신저가 주소 끝의 `-`와 `_`를 링크 밖으로 떼는 일이 있어서고, 헷갈리는 `l`, `o`, `0`,
 * `1`은 뺐다.
 */
export const firmRecordLinkCharacters = "abcdefghijkmnpqrstuvwxyz23456789";
export const firmRecordTokenLength = 26;

export const firmRecordTokenTextSchema = z.string()
  .length(firmRecordTokenLength)
  .regex(/^[a-km-np-z2-9]{26}$/)
  .meta({
    id: "FirmRecordTokenText",
    description: "Unguessable 130-bit token that opens one firm record without signing in.",
    example: "abcdefghijkmnpqrstuvwxyz23",
  });
