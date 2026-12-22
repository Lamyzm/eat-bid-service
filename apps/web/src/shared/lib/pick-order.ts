/**
 * @module 책임: 여러 개를 고르는 펼침(칩 펼침·사업장 고르기)의 고른 차례 규칙 하나 — 고른 것을 다시 누르면 빼고, 새로 고르면 끝에 붙인다 — 를
 * 맡는다. 고른 차례가 곧 뜻(공고 상세는 처음 고른 사업장이 기준)이라 정렬하지 않는다(#1177).
 */
export function togglePick(picked: readonly string[], value: string): readonly string[] {
  return picked.includes(value) ? picked.filter((item) => item !== value) : [...picked, value];
}
