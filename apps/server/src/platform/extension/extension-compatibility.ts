/**
 * @module 책임: 확장이 보낸 버전과 운영 설정의 최소 버전으로 계속 써도 되는지 판정하는 순수 규칙을 소유한다(#488).
 */
import { compareExtensionVersions, type ExtensionCompatibilityV1Response } from "@eatbid/contracts";

/** 최소 버전이 없으면(스위치 꺼짐) 늘 받는다. 같은 버전은 받는다 — 최소 버전은 "이 버전부터 쓸 수 있다"는 뜻이다. */
export function judgeExtensionCompatibility(version: string, minimumVersion: string | null): ExtensionCompatibilityV1Response {
  if (minimumVersion === null) return { verdict: "supported", minimumVersion: null };
  return {
    verdict: compareExtensionVersions(version, minimumVersion) < 0 ? "update-required" : "supported",
    minimumVersion,
  };
}
