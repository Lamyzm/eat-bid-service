/**
 * @module 책임: 업체 조회의 덧붙임(`include`)에서 `collected`만 뺀다(#1359). 이 값을 모르는 옛 server(배포가 web보다 늦은 틈)는 strict 입력이라
 * 400으로 거절하는데, 그때 먼저 있던 덧붙임까지 빼면 화면의 다른 칸이 함께 빈다.
 */
export function withoutCollected<Part extends string>(
  include: readonly Part[] | undefined
): Part[] | undefined {
  const rest = include?.filter((part) => part !== 'collected') ?? [];
  return rest.length === 0 ? undefined : rest;
}
