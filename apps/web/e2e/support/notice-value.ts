/** 시험 공고에서 사업장이 받는 값이다. 넣을 공고 시험과 새 홈 시험이 함께 쓴다. 값은 지어낸 것이고 같은 공고와 사업장이면 늘 같다. */

/** 사업장 열 곳이 값 셋을 나눠 받는다. 뒤 두 곳은 기록이 적어 전국 값을 받는다. */
export const OFFSETS = [0, 0, 0.0214, 0, 0.0214, 0.0587, 0, 0.0214] as const;
const NATIONAL_OFFSET = 0.0963;

/** 기초금액 대비 %다. 사업장이 없는 값과 기록이 적은 사업장은 전국 값이다. */
export function noticePercent(auctionId: string, index: number | null): number {
  const offset = index === null ? undefined : OFFSETS[index];
  return 90.02 + ((Number(auctionId) * 37) % 300) / 10_000 + (offset ?? NATIONAL_OFFSET);
}
