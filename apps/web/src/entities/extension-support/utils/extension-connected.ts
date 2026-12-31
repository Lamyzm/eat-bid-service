/** @module 책임: 크롬 확장 연결이 끝났는지, 아직 한 번도 없었는지를 정한다. 내 계정의 준비 단계, 위 머리 계정 단추의 점, `확장 설치` 단추가 같은 판정을 쓴다. */

/** 등록한 사업장이 모두 연결됐는가다. 사업장이 없으면 아직이다. */
export function isEveryBusinessConnected(
  businesses: readonly { readonly firstEatObservedAt: string | null }[]
): boolean {
  return (
    businesses.length > 0 &&
    businesses.every(({ firstEatObservedAt }) => firstEatObservedAt !== null)
  );
}

/**
 * 한 곳도 연결한 적이 없는가다. 한 곳이라도 연결했으면 확장은 이미 깔려 있다. 사업장이 없는 계정도 연결 전이다.
 */
export function isNoBusinessConnected(
  businesses: readonly { readonly firstEatObservedAt: string | null }[]
): boolean {
  return businesses.every(({ firstEatObservedAt }) => firstEatObservedAt === null);
}
