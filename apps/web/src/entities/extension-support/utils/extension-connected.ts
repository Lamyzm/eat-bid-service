/** @module 책임: 크롬 확장 연결이 끝났는지를 정한다. 내 계정의 준비 단계와 위 머리 계정 단추의 점이 같은 판정을 쓴다. */

/** 등록한 사업장이 모두 연결됐는가다. 사업장이 없으면 아직이다. */
export function isEveryBusinessConnected(
  businesses: readonly { readonly firstEatObservedAt: string | null }[]
): boolean {
  return (
    businesses.length > 0 &&
    businesses.every(({ firstEatObservedAt }) => firstEatObservedAt !== null)
  );
}
