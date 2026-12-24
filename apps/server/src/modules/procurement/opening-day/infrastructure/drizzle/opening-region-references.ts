/** @module 책임: 개찰 하루와 개찰일 목록의 줄이 가리키는 공고지역 코드 id를 이름 사전 한 벌로 모은다. */
import type { CodeReferenceRecord } from "../../../application/auction-reader";

/**
 * 같은 하루가 늘 같은 순서의 사전이어야 ETag가 맞으므로 id 순으로 놓는다. 회차 요약의 지역 id는 코드 표의 외래 키라 코드가 늘 있다. 없으면 원장이
 * 깨진 것이라 이름 없는 지역으로 메우지 않는다.
 */
export async function referencesOf(
  codeValueIds: readonly (bigint | null)[],
  read: (codeValueIds: bigint[]) => Promise<ReadonlyMap<bigint, CodeReferenceRecord>>,
): Promise<readonly CodeReferenceRecord[]> {
  const ids = [...new Set(codeValueIds)].filter((id) => id !== null).sort((left, right) => (left < right ? -1 : 1));
  const references = await read(ids);
  return ids.map((id) => {
    const reference = references.get(id);
    if (reference === undefined) throw new TypeError("Opening region code is missing");
    return reference;
  });
}
