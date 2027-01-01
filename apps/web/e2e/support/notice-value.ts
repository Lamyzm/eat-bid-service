/** 시험 공고에서 사업장이 받는 값이다. 넣을 공고 시험과 새 홈 시험이 함께 쓴다. 값은 지어낸 것이고 같은 공고와 사업장이면 늘 같다. */

/** 한 칸의 너비다. 화면이 보이는 셋째 자리에서 서로 다르게 보인다. */
const STEP = 0.0107;
/** 사업장이 받는 칸은 등록한 차례와 상관없이 흩어진다. 칸 수와 서로소라 이만큼의 사업장까지는 겹치지 않는다. */
const STEPS = 17;
const SCATTER = 5;
const NATIONAL_OFFSET = STEP * STEPS;

/** 기초금액 대비 %다. 한 공고에서는 사업장마다 값이 다르다(ADR 0156). 사업장이 없는 값은 전국 값이다. */
export function noticePercent(auctionId: string, index: number | null): number {
  const offset = index === null ? NATIONAL_OFFSET : STEP * ((index * SCATTER) % STEPS);
  return 90.02 + ((Number(auctionId) * 37) % 300) / 10_000 + offset;
}
