/**
 * 시험 자료의 %를 서버와 같은 길로 만든다. eaT는 투찰률을 셋째 자리에서 버리고, 서버는 그 투찰률에 예정가격 ÷ 기초금액을 곱해 기초금액 대비 %를 넷째 자리까지
 * 적는다(ADR 0074). 금액에서 바로 만들면 하루 그림과 다시 보기의 숫자가 0.001%p 어긋난다. 제품 코드는 import하지 않는다.
 */
import type { OpeningNoticeSource } from './notices';

type Amounts = Pick<OpeningNoticeSource, 'planned' | 'base'>;

export const points = (value: string) => ({ value, unit: 'percentage-points' as const });

/** 예정가격 대비 %인 투찰률이다. */
export const bidRate = (won: number, { planned }: Amounts) =>
  points((Math.floor((won * 100_000) / planned) / 1000).toFixed(3));

/** 투찰률이나 하한율을 기초금액 대비 %로 옮긴다. */
export const baseRate = (rate: string, { planned, base }: Amounts) =>
  points(((Number(rate) * planned) / base).toFixed(4));

/** 넣은 금액이 명단에 적히는 기초금액 대비 %다. */
export const listedRate = (won: number, amounts: Amounts) =>
  baseRate(bidRate(won, amounts).value, amounts);
