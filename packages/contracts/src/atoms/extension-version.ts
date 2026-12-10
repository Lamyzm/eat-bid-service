/**
 * @module 책임: 크롬 확장 manifest `version` 표기의 wire 형태와, 두 버전의 앞뒤를 정하는 비교 규칙을 소유한다.
 *
 * 크롬은 manifest `version`을 점으로 나눈 정수 1~4개(각 0~65535, 앞자리 0 없음)로만 받는다. 문자열 비교는 "0.10.0" < "0.9.0"으로
 * 틀리므로 비교는 반드시 이 모듈의 `compareExtensionVersions`로 한다 — 서버의 차단 판정과 시험이 같은 규칙을 쓴다.
 */
import { z } from "zod";

const EXTENSION_VERSION = /^(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){0,3}$/;

export const extensionVersionTextSchema = z.string()
  .min(1)
  .max(23)
  .regex(EXTENSION_VERSION)
  .meta({
    id: "ExtensionVersionText",
    description: "Chrome extension manifest version: one to four dot-separated integers without leading zeros.",
    example: "0.2.0",
  });

/** 빠진 자리는 0으로 본다("0.2" = "0.2.0.0"). 크롬이 업데이트 순서를 정하는 규칙과 같다. 음수면 a가 앞(옛) 버전이다. */
export function compareExtensionVersions(a: string, b: string): number {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let index = 0; index < 4; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
